# 🚀 D0xedDev Agent Hub — Deployment Guide

> **Status: CURRENT (rewritten 2026-11-23).** Operational entry point for deploying
> production. The authoritative map — verified host split, LIVE/SUPERSEDED/DEAD paths, the
> deployer flow and the drift log — is
> **[docs/deployment-architecture.md](deployment-architecture.md)**. Read that before
> changing any deploy path, and update it rather than starting a second doc.
>
> Earlier revisions of this file described a **PM2** deploy (`scripts/deploy.sh`,
> `ecosystem.config.js`, process-manager reloads). That path no longer exists on this host. The body was
> replaced, not edited; git history keeps the old text. Any guide that manages production
> processes with PM2 (an ecosystem config, zero-downtime reloads) describes a host that no
> longer exists — Docker Compose under systemd is the only runtime here.

## 1. What production actually is

| Surface | Host | Runs there | How it deploys |
| --- | --- | --- | --- |
| `d0xeddev.com`, `www.d0xeddev.com` | Vercel | Next.js UI | Vercel builds `main` on push |
| `api.d0xeddev.com` | this VPS | mesh/brain (`127.0.0.1:4021`) + the x402 seller plane under `/x402-api/` (`127.0.0.1:4020`) | systemd timer → Docker Compose |
| `admin.d0xeddev.com` | this VPS | admin UI | same app-plane container |
| `mesh.d0xeddev.com` | this VPS | mesh/brain API | same host, own nginx site |

The apex answers `307 → https://www.d0xeddev.com/`; `www` is the canonical 200.

## 2. Deploy — normally you do nothing

`d0xeddev-auto-deploy.timer` runs on the VPS **every 10 minutes**:

```bash
systemctl list-timers d0xeddev-auto-deploy.timer   # NEXT / LAST
tail -f /var/log/d0xeddev-auto-deploy.log
```

Each run: fetch `origin/main` → compare it with the **deployed marker**
(`/root/deploy-preserve/last-deployed-sha`, written only after a run actually finished) →
preserve VPS-local artifacts → hard-sync the checkout → merge the social ledger → self-heal
nested-copy artifacts → env preflight → **deploy-regression guards (fail closed)** → build
the app image → `deploy-compose.sh` → assert the **running container is the image just
built** → mark the SHA deployed. A red guard or a failed build aborts with the running
containers untouched, and the next tick retries.

Trigger a run now:

```bash
systemctl start --no-block d0xeddev-auto-deploy.service   # oneshot: without --no-block it blocks
```

⚠️ **Never `systemctl stop` that service.** The timer declares
`Requires=d0xeddev-auto-deploy.service`, so stopping the service also disarms the timer and
production silently loses its deploy cadence. Re-arm with
`systemctl start d0xeddev-auto-deploy.timer` and confirm `list-timers` shows a NEXT line.

**Docs-only commits skip the rebuild.** If every changed path is `docs/`, `*.md`,
`.github/` or `skills/social-engine/data/`, the checkout syncs and no image is built
(seconds instead of minutes). The image tag then intentionally names the last *built* tree
while the marker names what was deployed — the running code is identical. `art/` is
deliberately NOT on that list: the dashboard rebuild serves media.

## 3. Rollback

The image tag is built **locally and never pushed to a registry** — there is no `docker
pull` to fall back on. Two real options:

1. **Rebuild the known-good commit** (slow, always available): write that commit's SHA into
   `/root/deploy-preserve/last-deployed-sha`, `git -C /root/.hermes/docker-data/D0XEDDEV
   reset --hard <sha>` is *not* needed — the deployer will fetch and build it.
2. **Reuse a kept tag** (fast): `APP_IMAGE=ghcr.io/d0xeddevi0/d0xeddev-app:<sha> docker
   compose up -d` from the checkout. Keep at least one previous tag on the host for this.

## 4. From-scratch VPS bring-up (new host or rebuilt box)

```bash
apt-get update
apt-get install -y docker.io docker-compose-plugin git nginx
ufw allow OpenSSH && ufw allow 80,443/tcp && ufw enable   # verified state: ufw active
# SSH: password auth OFF, root key-only (PermitRootLogin without-password)

# the checkout the deployer owns and hard-syncs
git clone <repo> /root/.hermes/docker-data/D0XEDDEV

# read-only deploy key used to fetch origin/main
ssh-keygen -t ed25519 -f /root/.ssh/github_deploy_v2 -N ''   # add the .pub as a repo deploy key

# the deployer itself lives OUTSIDE the repo (it must survive git clean):
#   docs/ops/d0xeddev-auto-deploy.sh  ->  /root/scripts/d0xeddev-auto-deploy.sh
```

Units the host must have (verify with `systemctl list-units 'd0xeddev*'`):
`d0xeddev-auto-deploy.service` + `d0xeddev-auto-deploy.timer` (the deployer),
`d0xeddev-dashboard.service` (Next dashboard on `127.0.0.1:3000`),
`d0xeddev-social-listener.service` (the social/mention lane).

## 5. Environment

`.env` lives **only on the VPS**, at `/root/.hermes/docker-data/D0XEDDEV/.env`, and is
never committed. `.env.example` documents every name.

Core keys the preflight refuses to deploy without: `X402_PAYMENT_ADDRESS`, `ADMIN_WALLET`,
`BASE_RPC_URL`, `DATABASE_URL`, and `JWT_SECRET` (or `SESSION_SECRET`). The x402 plane also
needs `X402_NETWORK`, `X402_SERVER_PORT`, `CDP_JWT_API_KEY_NAME`, `CDP_JWT_API_KEY_SECRET`.
`APP_IMAGE` and `COMPOSE_PROJECT_NAME` are injected by the deployer — do not store them by hand.

Validate config without touching production:

```bash
./scripts/env-check.sh                              # normal validation
TRADING_READINESS_REQUIRED=true ./scripts/env-check.sh   # strict: non-zero unless trading is ready
```

## 6. Trading live-readiness gates

Regular env validation is **not** live-trading approval. Before enabling live trading on the
VPS, run the redacted readiness report:

```bash
npm run trading:live:readiness
TRADING_READINESS_REQUIRED=true ./scripts/env-check.sh
```

Live trading stays blocked unless that report says `overallReady=true`. Defaults that must
not be flipped casually: `TRADING_DRY_RUN=true`, `TRADING_KILL_SWITCH=true`, plus position
and loss caps (`ETH_PER_TRADE`, `MAX_DAILY_LOSS_ETH`, `MAX_OPEN_POSITIONS`,
`MIN_TRADE_SAFETY_SCORE`). The signer key (`TRADING_WALLET_PRIVATE_KEY`) never belongs in a
doc, an example, or the repo. Full gate list:
[docs/operations/trading-live-readiness-gates.md](operations/trading-live-readiness-gates.md).

## 7. Verify a deploy

```bash
docker ps --format '{{.Names}} {{.Image}} {{.Status}}'      # app-plane-app-1 maps :4020 and :5050
cat /root/deploy-preserve/last-deployed-sha                  # what the deployer treats as deployed
curl -s -o /dev/null -w '%{http_code}\n' localhost:4020/health    # 200
curl -s -o /dev/null -w '%{http_code}\n' localhost:5050/health    # 200 — ML sidecar, same container
curl -s -o /dev/null -w '%{http_code}\n' localhost:4020/api/agents/analytics   # 402 = healthy + priced
# the runtime closure is complete (a bad prune shows up here, NOT in /health):
docker logs --since 15m d0xeddev-app-plane-app-1 2>&1 | grep -icE 'cannot find module|MODULE_NOT_FOUND'
# public surface (allowlist: see docs/X402_DEPLOYMENT.md):
curl -s -o /dev/null -w '%{http_code}\n' https://api.d0xeddev.com/x402-api/health
curl -s -o /dev/null -w '%{http_code}\n' https://api.d0xeddev.com/x402-api/admin/dashboard   # 404 = correct
```

## 8. Troubleshooting

| Symptom | Cause | Action |
| --- | --- | --- |
| Log says `up-to-date`, image tag looks old | docs-only deploy (expected) | `grep 'sync only' /var/log/d0xeddev-auto-deploy.log` |
| Deployment stopped advancing entirely | decision ran on a stale signal | compare the marker with `origin/main`; see §2 of deployment-architecture.md |
| Run aborted, containers untouched | a deploy guard failed (by design) | `npm run test:deploy-guards`, then read the log line |
| Deploy never seems to fire | timer disarmed by a `systemctl stop` of the service | `systemctl start d0xeddev-auto-deploy.timer` |
| Website 503s on a premium route while `:4020` is healthy | route missing from the nginx allowlist | add it to the `$x402_plane_ok` map, `nginx -t`, reload |
