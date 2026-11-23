# Deployment Architecture & Deploy-Path Map

**This is the single source of truth for how code reaches production.**
If another document disagrees with this one, this one wins — and the drift should
be fixed here rather than in a second place.

Last verified against live infrastructure: **2026-11-23**.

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

Flow per run (fetch → compare SHA → deploy only if changed):

1. **Preserve** VPS-local runtime artifacts into `/root/deploy-preserve`
   (`.env`, `.compose.runtime.env`, `config-patched.js` — **holds CDP JWT
   credentials, never commit it**, `docker-compose.yml`, `skills/social-engine/data`).
2. `git reset --hard` + `git clean -fd` with explicit `-e` excludes protecting
   `.env*`, `secrets`, `config-patched.js`, `.compose.runtime.env`, `.cdp_*`.
   Ignored files (`node_modules`) survive.
3. **Restore** the preserved artifacts.
4. **Reconcile the social ledger**: `skills/social-engine/data/posted-tweets.json`
   is the duplicate-post ledger. The git-canonical copy and the preserved VPS
   snapshot are merged by union on entry key — they are never allowed to clobber
   each other. Never "simplify" this to a plain copy; it would cause duplicate posts.
5. **Env preflight** — refuses to deploy if `.env` lacks any of
   `X402_PAYMENT_ADDRESS`, `ADMIN_WALLET`, `BASE_RPC_URL`, `DATABASE_URL`,
   `JWT_SECRET|SESSION_SECRET`. Guards the silent-config-loss failure mode.
6. **Re-apply the `config-patched.js` volume mount** into `docker-compose.yml`
   via an inline `awk` insert, but only if absent (idempotent).
7. `docker build -t ghcr.io/d0xeddevi0/d0xeddev-app:<sha> .`
8. `APP_IMAGE=… COMPOSE_PROJECT_NAME=d0xeddev-app-plane bash scripts/deploy-compose.sh`
9. Health check; rebuild + restart the systemd Next dashboard on `:3000`
   (`d0xeddev-dashboard.service`) — **non-fatal**: a dashboard build failure logs
   a WARN and does not roll back the docker deploy.

> **The image tag is a lie about provenance:** it is named `ghcr.io/…` but is built
> **locally and never pushed**. There is no registry copy. Rollback = rebuild from
> the commit (the timer will do it), **not** `docker pull`. Any doc implying
> GHCR-backed rollback is wrong.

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
#   → the running image tag IS the live commit on the app-plane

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
## 7. Open drift to fix

1. **`deploy-vps.yml` reads as live.** Marked SUPERSEDED in-file on 2026-11-23;
   it should eventually be deleted rather than carried.
2. **`docker-compose.yml` is mutated on the VPS at every deploy** (step A.6).
   Production compose therefore differs from the repo's. The `config-patched.js`
   volume mount belongs in the repo file.
3. **`config-patched.js` is untracked production state — and must STAY untracked.**
   It carries **CDP JWT credentials**, so committing it would leak secrets. It is a
   CDP config patch mounted into the container, and it exists only in
   `/root/deploy-preserve` — losing that directory breaks production with no git
   recovery path. Correct fixes: (a) declare the volume mount in the repo
   `docker-compose.yml` instead of the runtime `awk` insert, and (b) keep a secure
   off-box backup of the file itself. **Never** solve this by tracking the file.
4. **Stale docs.** `docs/DEPLOY.md` calls itself "THE deployment doc" but describes
   the retired PM2 path; `docs/DEPLOYMENT.md` and `docs/X402_DEPLOYMENT.md` are
   PM2-era too (`X402_DEPLOYMENT.md` still says "Docker (Future) — coming soon"
   while Docker *is* production). Redirect banners added 2026-11-23; a real
   rewrite is still owed.
5. **`uptime-monitor.yml` remediation steps reference PM2** (`pm2 list`,
   `pm2 restart`, `scripts/rollback.sh`) — wrong for the docker path.
6. **`/root/deploy-preserve` holds non-essential weight** — a 130MB
   `operator-main.bundle`, token tarballs, and stale nginx/env backups live
   alongside the critical preserve files.
7. **`d0xeddev.xyz` nginx site is unreachable** — DNS points to `2.57.91.91`,
   not the VPS. Confirm whether that host serves it, or retire the site config.
8. **ML port disagreement** — docs say `5001` (PM2 era), compose serves `5050`.
9. **Secrets stay out of git by design** — `.env`, `.compose.runtime.env`,
   `devio-x402-server/.env`, `.env.github-actions-runtime`. Do not commit them;
   the preflight gate (step A.5) is the guard against silent loss.
