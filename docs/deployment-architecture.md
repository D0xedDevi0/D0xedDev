# Deployment Architecture & Deploy-Path Map

**This is the single source of truth for how code reaches production.**
If another document disagrees with this one, this one wins — and the drift should
be fixed here rather than in a second place.

Last verified against live infrastructure: **2026-11-23**, deploy `f629d94` —
the cached-ML-layer build was confirmed in production (`ML artifacts verified`),
the app plane came up healthy on that image, and the duplicate-post ledger
survived the checkout reset (306 entries).

---

## 1. Production hosts (verified by DNS + response headers)

Pushing to `main` deploys to **two independent hosts**. This split is the most
common source of "wait, which deploy?" confusion.

| Domain | Real host | Evidence |
|---|---|---|
| `www.d0xeddev.com` | **Vercel** (`216.150.1.1`, `216.150.16.1`) | `server: Vercel`, `x-vercel-cache: HIT` |
| `d0xeddev.com` (apex) | **Vercel** (`216.198.79.1`) | Vercel apex range |
| `baseddoom.com` | **Vercel** (`216.150.x`) | same range |
| `api.d0xeddev.com` | **dev-vps** (`72.61.126.246`) | `server: nginx/1.24.0` |
| `admin.d0xeddev.com` | **dev-vps** | nginx → `127.0.0.1:3000` |
| `mesh.d0xeddev.com` | **dev-vps** | nginx → `127.0.0.1:8899` |
| `d0xeddev.xyz` | **not the VPS** (`2.57.91.91`) | VPS carries an nginx site for it that DNS never reaches — see 7.7 |

`www` is **not** in the VPS nginx config at all. So a successful VPS deploy tells
you nothing about the www/Vercel deployment, and vice versa. They must be
verified separately (section 6).

---
## 2. LIVE path A — VPS-native auto-deployer (systemd timer) — PRODUCTION

The primary path does **not** use GitHub Actions.

- Unit: `d0xeddev-auto-deploy.timer` (every 10 min) → `d0xeddev-auto-deploy.service`
- Script: `/root/scripts/d0xeddev-auto-deploy.sh`
- Log: `/var/log/d0xeddev-auto-deploy.log`
- Deploy key: `/root/.ssh/github_deploy_v2` (reads `D0xedDevi0/D0XEDDEV-private`)
- Shared checkout: `/root/.hermes/docker-data/D0XEDDEV`
- Preserve dir: `/root/deploy-preserve`

Flow per run (fetch → compare against the *deployed* marker → deploy only if the box is behind):

0. **Decide whether there is anything to do.** Compares `origin/main` with
   `/root/deploy-preserve/last-deployed-sha` — a marker written only by a run that actually
   finished (build → compose deploy → health → the running-image assertion in step 9b);
   while no marker exists it falls back to the SHA of the image the running container is
   actually on. It must **not** compare against the checkout SHA: step 2 resets the
   checkout to the new tip *before* the guards and the build run, so any failure after that
   point used to leave `checkout == origin/main`, and every later run logged `up-to-date`
   while the box stayed on the old image. Measured 2026-11-23: a red guard at 13:44 froze
   the deployment on `1bc4e012` while `origin/main` was `d4bffb73`, and the 13:55 run
   reported `up-to-date d4bffb73` without ever building it.

1. **Preserve** VPS-local runtime artifacts into `/root/deploy-preserve`
   (`.env`, `.compose.runtime.env`, `config-patched.js` — **holds CDP JWT
   credentials, never commit it**, `docker-compose.yml`, `skills/social-engine/data`).
   ⚠️ The `social-engine/data` preserve must copy **contents** (`cp -rf src/. "$dst/"`),
   never the directory itself. `cp -rf src "$dst"` with `$dst` already present copies
   *into* it, nesting one more `data/` level per run, and the restore carries that level
   back into the checkout. Measured before removal (2026-11-23): **12 levels / 100,797
   files / 433 MB allocated, 64.2 s per copy — twice per run.**
2. `git reset --hard` + `git clean -fd` with explicit `-e` excludes protecting
   `.env*`, `secrets`, `config-patched.js`, `.compose.runtime.env`, `.cdp_*`.
   Ignored files (`node_modules`) survive.
3. **Restore** the preserved artifacts.
4. **Reconcile the social ledger**: `skills/social-engine/data/posted-tweets.json`
   is the duplicate-post ledger. The git-canonical copy and the preserved VPS
   snapshot are merged by union on entry key — they are never allowed to clobber
   each other. Never "simplify" this to a plain copy; it would cause duplicate posts.
4b. **Self-heal recursive-copy artifacts** (added 2026-11-23): if
   `skills/social-engine/data/data` or `$BK/social-data/data` exists, log a WARNING and
   `rm -rf` it. This guards the whole class of `cp -rf src existing-dir` nesting bugs, not
   one instance — the guards run after the ledger merge, in the deployer script.
5. **Env preflight** — refuses to deploy if `.env` lacks any of
   `X402_PAYMENT_ADDRESS`, `ADMIN_WALLET`, `BASE_RPC_URL`, `DATABASE_URL`,
   `JWT_SECRET|SESSION_SECRET`. Guards the silent-config-loss failure mode.
6. **Re-apply the `config-patched.js` volume mount** into `docker-compose.yml`
   via an inline `awk` insert, but only if absent (idempotent). The mount is now
   declared in the repo's own compose file (drift 2, fixed), so this is a no-op on
   current checkouts — it survives only as a safety net for older ones.
7. **Classify the change.** If *every* changed path is docs/metadata only
   (`docs/`, `*.md`, `.github/`, `skills/social-engine/data/`), stop here: the
   checkout is synced but the rebuild and container restart are skipped. This is
   what makes the frequent `log(social)` commits cost seconds instead of minutes.
   Anything else falls through to a full build. The fast path **writes the deployed
   marker** as well, so an unchanged tree cannot trigger a rebuild on the next tick.
7b. **Deploy-regression guards** (added 2026-11-23) — before any build or container work,
   run `npm run test:deploy-guards` (`scripts/test-deploy-regressions.ts` +
   `scripts/test-compose-env-overlay.ts`) against the freshly synced checkout and **abort
   the run if either fails** (fail closed; logs why). They are skipped with a WARNING only
   when the checkout has no `node_modules/.bin/tsx`, so the gate can never brick a fresh
   clone. Both guards had been RED on `main` with nothing running them — no
   `package.json` entry, no CI job, no deployer step — which is how the deploy path lost
   its test guard in the first place.
8. `docker build -t ghcr.io/d0xeddevi0/d0xeddev-app:<sha> .` (the ML layer is
   cached; see build economics below)
9. `APP_IMAGE=… COMPOSE_PROJECT_NAME=d0xeddev-app-plane bash scripts/deploy-compose.sh`
9b. **Assert the container that is running is the image just built** (added 2026-11-23):
   "compose exited 0" is not that claim — if the image reference never reached the compose
   env, compose recreates the *old* image and the health check still passes. A mismatch logs
   both tags, exits 1 and leaves the deployed marker untouched.
10. Health check; rebuild + restart the systemd Next dashboard on `:3000`
   (`d0xeddev-dashboard.service`) — **non-fatal**: a dashboard build failure logs
   a WARN and does not roll back the docker deploy.
11. **Mark the SHA deployed** — atomically write `origin/main`'s SHA into
   `/root/deploy-preserve/last-deployed-sha`. Only here, and only after steps 8–10 passed.
   To redeploy a SHA by hand: write it into the marker (or delete the file) and run the
   script.
   A run that fails (red guard, failed build, unhealthy container) never writes the marker,
   so the next tick retries it — that is the point. If a pushed head is genuinely broken
   and the retry loop should stop, write that SHA into the marker: the deployer then
   treats it as done and stays quiet until `origin/main` moves again.

> **The image tag is a lie about provenance:** it is named `ghcr.io/…` but is built
> **locally and never pushed**. There is no registry copy. Rollback = rebuild from
> the commit (the timer will do it), **not** `docker pull`. Any doc implying
> GHCR-backed rollback is wrong.
>
> **Build economics:** the ML training step used to sit *after* `COPY . .`, so every
> commit — docs-only included — retrained the model, costing roughly 9 of the
> ~10–15 min deploy. It now runs in its own cacheable layer, and docs/metadata-only
> commits skip the rebuild entirely (step A.7). A cold or `ml/` build is still slow.

---
## 3. LIVE path B — Vercel

- Config: `.vercel/project.json` — project `d0-xeddev`, `projectId prj_3GPL3AZanMNU1c3FG8pWy3G7RPgA`
- Trigger: every push to `main`
- Serves: `www.d0xeddev.com`, apex `d0xeddev.com`, `baseddoom.com`

---

## 4. SUPERSEDED / DEAD paths — do not use

| Path | Status | Why |
|---|---|---|
| `.github/workflows/deploy-vps.yml` | **SUPERSEDED** | Replaced by path A (its own successor says so). Self-hosted runner unit `actions.runner.d0xeddev.service` is **disabled** and the repo has no Actions deploy secrets, so it **cannot run**. If re-enabled it would push to GHCR, which nothing consumes. |
| `scripts/rollback.sh` (PM2-era version) | **REPLACED 2026-11-23** | Reloaded PM2 processes and re-installed host dependencies. Now docker-native (pins `APP_IMAGE` to a commit and stops the timer). Legacy kept at `scripts/archive/rollback.pm2-legacy.sh`. |
| `scripts/deploy.sh` + `ecosystem.config.js` | **SUPERSEDED** | Legacy PM2 deployer. Referenced only by the dead `deploy-vps.yml` (`use_compose=false`) and by stale docs. |
| `scripts/deploy-with-sentry.sh` | **DUPLICATE** | Overlaps `sentry-release.yml` (both create Sentry releases). Pick one. |
| `.github/workflows/probe-selfhosted.yml` | **DEAD** | Targets the disabled self-hosted runner. |
| `.github/workflows/python-publish.yml` | **DEAD STUB** | Unmodified template; no root Python package exists — `python -m build` cannot succeed. |
| `.github/workflows/generator-generic-ossf-slsa3-publish.yml` | **DEAD STUB** | Unmodified template emitting dummy `artifact1`/`artifact2`. |
| `.github/workflows/sentry-release.yml` | **DORMANT** | No-ops unless `SENTRY_AUTH_TOKEN`/`ORG`/`PROJECT` are set. |
| `.github/workflows/datadog-synthetics.yml` | **DORMANT** | No-ops unless `DD_API_KEY`/`DD_APP_KEY` are set. |
| `scripts/deploy-mainnet.sh` | **ONE-SHOT, VALUE-MOVING** | Interactive 8-phase `$DEVIO` launch (token/gov/timelock/staking/pool on Base mainnet). Spends real ETH. Never wire this into CI or an app deploy. |

The remaining workflows (`ci.yml`, `ci-gate.yml`, `security.yml`,
`security-audit.yml`, `hardhat-tests.yml`, `x402-server-tests.yml`,
`ml-pipeline-ci.yml`, `verify-contracts.yml`, `uptime-monitor.yml`,
`ssh-probe-deploy-path.yml`) are **CI/checks only — they do not deploy the app.**
`uptime-monitor.yml` polls `api.d0xeddev.com/health` + `www.d0xeddev.com` on a
`*/15` schedule and manages issues.

---
## 5. Services on dev-vps (what production actually runs)

systemd services, all enabled and restart-always unless noted:

- `d0xeddev-auto-deploy.timer` — path A
- `d0xeddev-dashboard.service` — Next on `127.0.0.1:3000` (admin + `/paraswarm-ui`)
- `d0xeddev-social-listener.service` — X reply listener (`npm run social:start`),
  `SOCIAL_DRY_RUN=false`; scheduler disabled, poll 180s
- `based-nukem-telegram.service` — safety screener bot; note `SOCIAL_DRY_RUN=true`
  while `BASED_NUKEM_TELEGRAM_DRY_RUN=false`
- `d0xed-holder.service` (`:4027`), `d0xeddev-algorand-x402.service` (`:4024`)
- `neural-mesh.service` (`:4021`), `mesh-terminal.service` (`:8899`),
  `mesh-aggregator-api.service` (`:4026`)
- `hermes-events-ingest.service` (`:8787`), `hermes-ops.service` (`:8788`)
- docker: `d0xeddev-app-plane-app-1` (x402 `:4020`, ML `:5050`), `postgresql` (`:5432`)

`api.d0xeddev.com` is one nginx fronting ~20 upstreams (`/brain`, `/mesh/*`,
`/x402-api/`, `/paraswarm/`, `/loop`, `/algorand-x402/`, `/hermes-events`, …).
Domains: `api`, `admin`, `mesh`. Full nginx map: `/etc/nginx/sites-enabled/`.

---

## 6. How to verify each path

```bash
# VPS path — is my commit live?
ssh -F /opt/data/.ssh/config dev-vps 'tail -5 /var/log/d0xeddev-auto-deploy.log'
ssh -F /opt/data/.ssh/config dev-vps "docker ps --format '{{.Names}} {{.Image}}'"
#   → the running image tag IS the live commit on the app-plane, WITH ONE
#     EXCEPTION: docs/metadata-only commits sync the checkout without rebuilding,
#     so the tag intentionally lags. The log says "sync only, no rebuild" for
#     those; the tag still identifies exactly which code is running.

# Vercel path — is www actually served by Vercel?
curl -sI https://www.d0xeddev.com/ | grep -i '^server\|x-vercel'
#   → "server: Vercel" proves the host, NOT which SHA it built

# Both hosts healthy?
curl -s -o /dev/null -w '%{http_code}\n' https://api.d0xeddev.com/health
curl -s -o /dev/null -w '%{http_code}\n' https://www.d0xeddev.com/
```

**Honest limit:** the Vercel deployment *row* (which SHA is `Ready`) is not
verifiable from this container — there is no Vercel token here. Live HTTP success
proves the site is up, not which commit it is. A dashboard glance settles it.

---
## 7. Measured deploy cost (real numbers, not estimates)

Taken from `/var/log/d0xeddev-auto-deploy.log` for a **full build** (deploy `d832cfc2f`),
total **15.3 min**:

| Phase | Cost | Notes |
|---|---|---|
| pre-build: preserve + `git reset --hard` + `git clean -fd` + ledger union | 2.9 min | `git clean` dominates — drift #11 |
| build: export image (`#18`) | 4.8 min | **largest single lever: image size** |
| build: export image (`#18`) — **after 2026-11-23** | 29.8 s (`docker save`, same host, same method) | **image 8.42 GB -> 5.8 GB (-31%)**; whole run 8m38s -> 5m26s |
| build: export image (`#18`) — **end state 2026-11-23** | 12.05 s (`docker save`, same host, same method) | **image 8.42 GB -> 2.09 GB (-75%)**; `docker save` 41.4 s -> 12.05 s, payload 1.89 GB -> 0.44 GB |
| build: `COPY . .` (`#16`) | 2.4 min | build context size |
| build: `COPY ml/` (`#14`) | 1.3 min | |
| build: ML train + evaluate (`#15`) | 11.5 s | **not a bottleneck** |
| `docker compose up -d` + health checks | 1.4 min | |
| dashboard `next build` + restart | 1.2 min | |

- **Docs-only commit = 3.4 min**, because it skips the image build entirely (sync only).
- ⚠️ **Correction to an earlier claim.** ML training was described as "~9 of the ~13 min
  deploy". That was an inference, not a measurement — it is **11.5 s**. The ML-layer hoist
  still isolates `ml/` from app-code changes, but it is *not* the efficiency win; the
  docs-only fast path is, and it saves ~12 min on the frequent data-log commits.
- Untapped levers, in order of size: image size (export), build context (`COPY . .`),
  pre-build `git clean` (drift #11).

## 8. Drift log — status-bearing

Fixed items keep their evidence, so a later session does not "rediscover" them.

| # | Item | Status |
|---|---|---|
| 1 | `deploy-vps.yml` reads as live | 🟡 **BANNERED** — SUPERSEDED header in-file (2026-11-23); deletion still owed. |
| 2 | `docker-compose.yml` is mutated on the VPS every deploy | ✅ **FIXED** — the `config-patched.js` mount is declared in the repo compose. Verified structurally identical to production once comments are ignored, so the runtime `awk` insert is now a no-op. |
| 3 | `config-patched.js` is untracked, credential-bearing production state | 🟡 **INTERIM** — repo-mount half fixed (3a). Off-box half (3b) is covered by an **encrypted envelope** (gzip + AES-256-CBC/PBKDF2-300k, key = the existing Hermes-vault passphrase, no new secret) in two places: a host-side skill reference and `/opt/data/backups/deploy-preserve/config-patched.js.enc` (mode 600 on dev-vps). Hash-pinned: plaintext `77dc183118669ca17b6d7c47aac0f470a9178f3d55a2d0bed6bea8482e1e6c3b` / 9020 B, ciphertext `238d0ed104806959735d15d42b4446cf06a07d4f131b04cb29ac8c7c0dab089d` / 3184 B — both copies decode to that ciphertext and it round-trips to the plaintext hash. Import into the Hermes vault is **blocked, not skipped**: the vault is host-only and unreachable from every execution context the agent has (the sandbox has its own `/opt/data`; scripts written there are absent host-side). Owner accepted the interim state 2026-11-23. **Never** fix this by tracking the file. |
| 4 | PM2-era deployment docs | 🟠 **PARTIAL** — redirect banners added; rewrite/removal still owed. `docs/DEPLOY.md` **cannot simply be deleted**: `scripts/test-trading-readiness-env-bridge.ts` asserts strings inside it. |
| 5 | `uptime-monitor.yml` remediation named PM2 | ✅ **FIXED** — docker-native steps, plus a durable-rollback line (revert on `main`). |
| 6 | `scripts/rollback.sh` was PM2-era, yet is the incident path | ✅ **FIXED** — rewritten docker-native: validates the SHA, stops the timer (which would otherwise silently undo the rollback within 10 min), builds/pins `APP_IMAGE` for that commit, delegates to the proven `deploy-compose.sh`. Requires `--yes`; `--dry-run` verified inert. Legacy archived. |
| 7 | Every commit paid a full rebuild **and** model retrain | ✅ **FIXED** — the train step ran after `COPY . .`, so `log(social)` commits retrained the model for ~9 min. It now runs in its own layer (`COPY ml/`): `ml/` is self-contained (verified — no imports or `sys.path` escapes) and model artifacts are in `.dockerignore` so a stray local file cannot shadow it. Docs/metadata-only commits skip the build and restart outright (step A.7). |
| 8 | `/root/deploy-preserve` carries non-essential weight | ⬜ **OPEN** — a 130MB `operator-main.bundle`, token tarballs and stale nginx/env backups sit beside the critical files. Needs per-item classification before removal. |
| 9 | `d0xeddev.xyz` nginx site is unreachable | ⬜ **OPEN** — DNS points at `2.57.91.91`, not this VPS. Confirm ownership or retire the site. |
| 10 | ML port disagreement (`5001` in docs vs `5050` in compose) | ✅ **FIXED** — live check: `:5001` unreachable, `:5050` = 200 (container-published). Removed the dead 5001 probe from `scripts/health-check.ts`, defaulted `ML_PORT` to 5050 in `validate-deploy.sh`, and corrected every current-tense doc claim. `5001` remains only in the retired PM2-era guides. |
| 11 | Secrets must stay untracked | ⬜ **PERMANENT** — `.env`, `.compose.runtime.env`, `devio-x402-server/.env`, `.env.github-actions-runtime`; the preflight gate (step A.5) is the guard against silent loss. |
| 12 | Recursive `cp` nested the social-data preserve one level per run | ✅ **FIXED** — `cp -rf skills/social-engine/data "$BK/social-data"` against an existing target copied *into* it, and the restore carried the new `data/` level back into the checkout, so the tree deepened every run to **12 levels / 100,797 files / 433 MB allocated** (64.2 s per copy, twice per run). Removed 2026-11-23 after proving `unique_to_deep=0` — every lock id in the nest already existed at the top level, so no state was unique to it. The deployer now copies contents (`src/.`) and step 4b self-heals any recurrence. Checkout data dir: 433 MB → 7.9 MB, +850 MB filesystem. |
| 13 | Deploy-regression guards were RED and **nothing ran them** | ✅ **FIXED** — `scripts/test-deploy-regressions.ts` failed on a stale `sources=(...)` literal (the array gained `.compose.runtime.env`; it asserted membership where the guarantee is *order*), `scripts/test-compose-env-overlay.ts` failed because its fixture predated the fail-closed `DATABASE_URL` requirement. Both repaired, plus an explicit ordering assertion for the last-value-wins merge. Now wired to actually run: `npm run test:deploy-guards`, a `deploy-regressions` check in `.github/workflows/ci-gate.yml`, and deployer section 4c (the gate immediately after the docs-only fast path and before any build), which aborts the deploy if either guard fails. |
| 14 | The app image shipped 2.1 GB of build-only weight | ✅ **FIXED** — layer triage (`docker history`) showed `COPY . .` at 1.98 GB and `npm ci` at 2.3 GB. Two causes. (a) **Docker's `.dockerignore` is not recursive**: a bare `node_modules` matches only the context root, so `admin-ui/node_modules` (349 MB), `devio-contracts/node_modules` (319 MB) and every `skills/*/node_modules` (~417 MB) were copied into the image — ~1.1 GB the runtime never touches (it runs `node devio-x402-server/index.js` + `python3 -m ml.inference.predict`). Fixed with `**/node_modules`, `**/.next`, `**/coverage`, `**/.git`: `COPY . .` 1.98 -> 1.23 GB. (b) `npm ci` baked its **872 MB cache** into `/root/.npm`; `npm cache clean --force` now runs in the *same* `RUN` (a later layer cannot shrink an earlier one), and the `npx --package=prisma` download is removed after generate — `npm ci` 2.3 -> 1.89 GB, x402 ci 634 -> 497 MB, prisma 422 -> 294 MB. Net: image **8.42 -> 5.8 GB (-31%)**, `docker save` 41.4 -> 29.8 s, deploy run 8m38s -> 5m26s. Export was 4.8 min of every full build, so this is the lever that mattered. |
| 15 | The image shipped 3.3 GB the container can never execute | ✅ **FIXED** — `scripts/container/trace-runtime-closure.mjs` (`npm run trace:runtime`) resolves the entrypoint's whole import graph with esbuild: the container runs two processes (`node devio-x402-server/index.js`, `python3 -m ml.inference.predict`) and its JS closure is 2,651 files — 115 packages from `devio-x402-server/node_modules`, and only `bufferutil` / `node-gyp-build` / `utf-8-validate` from the root tree, which are `ws`'s OPTIONAL native accelerators, `require`d in a try/catch and skipped when absent. Two things had to go: (a) `.venv-check4` (790 MB) + `.venv` (292 MB), untracked experiment interpreters that `COPY . .` picked up — now `.venv*` in `.dockerignore`; (b) the root `npm ci --omit=dev`, 1.8 GB of Next/Vercel/wallet-UI dependencies, no longer installed at all. Prisma generates into `devio-x402-server/node_modules/.prisma/client`, not the root, so nothing else moved; the deploy-regression guard now asserts the root install stays gone and requires this trace as the justification (verified to fire when `RUN npm ci` is reintroduced). Image **8.42 -> 2.09 GB (-75%)**, `/app` 4.1 GB -> 585 MB, and the 62-route battery returns an identical status histogram with zero module-resolution errors in the container log. |
| 16 | A failed deploy after the sync stalled the deployment permanently | ✅ **FIXED** — the up-to-date test compared the checkout SHA with `origin/main`, but section 3 resets the checkout to the new tip *before* the guards and the build run. Any failure after that point therefore left `checkout == origin/main`, and every later run logged `up-to-date` while the box kept serving the old image: on 2026-11-23 13:44 a red guard aborted the run, and the 13:55 run reported `up-to-date d4bffb73` without ever building it. The deployer now decides from `/root/deploy-preserve/last-deployed-sha`, written only after build → compose deploy → health → an assertion that the *running* container is the image just built, falling back to the running container's image SHA while no marker exists. The docs-only fast path writes the marker too, so an unchanged tree cannot trigger a rebuild. |
| 17 | Three top-level deploy guides described a host that no longer exists | ✅ **FIXED (2026-11-23)** — `docs/DEPLOY.md` (595 lines of PM2, `scripts/deploy.sh`, `ecosystem.config.js`), `docs/DEPLOYMENT.md` and `docs/X402_DEPLOYMENT.md` (testnet-only, hand-run server, "Docker coming soon") were rewritten against the live host: the timer/Docker path, the deployed marker, the `$x402_plane_ok` allowlist and the `/x402-api/` prefix, the kept-tag rollback, and the trading live-readiness gates. Note the contract: `scripts/test-trading-readiness-env-bridge.ts` asserts two exact command strings inside DEPLOY.md — keep them when editing. The same pass found a real operator bug: `scripts/env-check.sh` invokes `npm run trading:live:readiness`, a script missing from `package.json`, so the documented strict gate could not run at all; it now exists and the report executes (redacted, `overallReady:false`). |
| 18 | **The live deploy path has no Prisma migration step** | ⚠️ **OPEN (by choice)** — `prisma migrate deploy` appears only in the retired `scripts/deploy.sh`; the Docker deployer never runs it. A commit touching `devio-x402-server/prisma/` would land without its schema change. Documented in `docs/GO_LIVE.md` (Phase B) with the manual command. Deliberately *not* auto-wired: a DB-mutating step inside an unattended 10-minute deploy loop is a decision, not a cleanup. |
| 19 | **10 tests that no npm script wrapped were RED on main, invisibly** | ✅ **PARTLY FIXED** — the unwired sweep found 35 pass / 10 fail. Three asserted literal source strings that had legitimately changed: the x402 mount (`app.use(createEscrowMiddleware(x402PaymentMiddleware))`), the social-status mode (now multi-line: credential readiness + app-plane dry-run), and missing trading-gate npm wiring (script added). Repaired as semantic assertions — route/pricing/order, derivation ingredients, reportable literals — never weakened. Remainder: 5 visual-media tests under source-level diagnosis; 2 env-gated (`test-cdp-facilitator` needs CDP creds, `test-llm-router-config` needs local Ollama). New `scripts/run-all-tests.sh` + `npm run test:sweep` runs **every** `scripts/test-*.ts`, so this class cannot rot silently again. |
| 20 | **Docs and scripts pointed operators at a runtime that does not exist** | ✅ **FIXED (2026-11-23)** — `docs/GO_LIVE.md` rewritten (229 lines, 0 PM2 refs): its emergency table said `pm2 stop all` and its Quick Start used `/data/.openclaw/workspace`; both now name the real host path, the systemd units, `docker compose …`, and the ⚠️ that stopping the deploy service also disarms the timer. `scripts/go-live.sh` + `scripts/verify-mainnet.sh` (invoked by that runbook) call PM2 5 and 11 times — banner-marked PM2-era. Removed a **fictional** emergency lever the runbook told operators to set (`X402_ENABLED`, absent from the server); the nginx `$x402_plane_ok` allowlist is the real public kill switch. `.github/workflows/deploy-vps.yml`: dropped the `push` trigger (superseded workflow queued on a disabled runner) — manual dispatch only, 5 jobs. `docs/PM2_ECOSYSTEM.md` → `docs/archive/`. |
| 21 | **`uploadEnabled: true` on the visual-media receipt — intentional enablement or fail-open regression?** | ✅ **RESOLVED (2026-11-24) — fail-closed and single-sourced.** Decided on a fact, not a coin-flip: the lane is *live-disabled* (`/api/social/status` returns `visualMedia.mode: "disabled"`, `providerCallsEnabled: false`, `receiptCount24h: 0`), so the flag was inert in production in either direction — and against an inert flag the repo's own contract decides (origin literal `false`, the public status page, both contract tests). `platform-router.ts` now sets `uploadEnabled: VISUAL_MEDIA_UPLOAD_ENABLED`, a documented constant defaulting to `false`, with the review-only reason string restored. Enabling uploads is now a deliberate edit of one named constant in lockstep with `PublicVisualMediaStatus.uploadEnabled` and the two tests — not a constant nobody decided on. Both tests are green. **History:**  `platform-router.ts:128` was hardcoded `true` by `742eb138` (Social engine v3); before it, the value was fail-closed `false` with the reason "Generated media is ready for review; platform upload remains disabled in this lane". It gates the LIVE tweet-attach path (`platform-router.ts:238` → `twitter-client.ts:367`), and two unwired tests plus `app/lib/public-status.ts` still assert/report `false`. For *intentional*: the reason string was deliberately rewritten to "Generated media is ready for upload + attach", and the lane exists to put images on posts. For *regression*: it landed in the same commit as the aspect-ratio and spend-cap drifts, the public status page was never updated, and the interface type was widened from the literal `false`. Flipping a live posting gate either way on evidence this even is not a cleanup, so the code is untouched and the two tests stay RED as the standing signal. |
