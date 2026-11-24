# 🚀 D0xedDev Agent Hub — Mainnet Go-Live Runbook

> **Status: CURRENT (rewritten 2026-11-23).** The earlier revision assumed PM2, `scripts/deploy.sh`
> and a `/data/.openclaw/workspace` checkout — none of which exist on this host. Runtime is Docker
> Compose under systemd; deploys are automatic. Related: [DEPLOY.md](DEPLOY.md) (operations),
> [deployment-architecture.md](deployment-architecture.md) (topology + drift log),
> [GO_LIVE_REHEARSAL.md](GO_LIVE_REHEARSAL.md), [TESTING.md](TESTING.md).
>
> ⚠️ `scripts/go-live.sh` and `scripts/verify-mainnet.sh` predate the Docker runtime (they call PM2).
> Treat their output as advisory and use the commands in this file. `scripts/deploy.sh` is retired.

---

## Prerequisites

- [ ] SSH access to the VPS (key-only root)
- [ ] All code merged to `main` — the deployer ships it within 10 minutes, nothing to run
- [ ] `.env` on the VPS configured with production values (see `.env.example`)
- [ ] `./scripts/env-check.sh` passes on the host
- [ ] PostgreSQL reachable (`postgresql-kivj-postgresql-1` on `127.0.0.1:5432`)
- [ ] Base Mainnet ETH for gas (flywheel wallet + contract deployer)
- [ ] CDP API key in **ECDSA P-256 / ES256** format (not Ed25519)
- [ ] `ALCHEMY_API_KEY` set to a Base Mainnet endpoint
- [ ] Docker + Compose present — **PM2 is not installed and is no longer used**

---

## Step 0: Dry-run rehearsal (non-mutating)

Before any real activation, rehearse without deploying, restarting, editing env, posting, calling
providers, or sending on-chain transactions:

```bash
npm run test:go-live-rehearsal
npm run go-live:rehearsal
```

No hard blockers may remain before activation. Local runtime probes may warn when services are not
running locally — that is expected. See [GO_LIVE_REHEARSAL.md](GO_LIVE_REHEARSAL.md).

---

## Quick start (automated)

```bash
ssh <vps>                       # the checkout the deployer owns:
cd /root/.hermes/docker-data/D0XEDDEV
```

There is no go-live script that matches the current runtime; the phases below are the runbook.
The queue-to-production path is automatic: `systemctl list-timers d0xeddev-auto-deploy.timer`.

---

### Phase A: Pre-flight

```bash
./scripts/env-check.sh                                  # normal validation
TRADING_READINESS_REQUIRED=true ./scripts/env-check.sh  # strict: fails unless trading is ready
```

Confirm manually:

- [ ] `.env` is real values, not a copy of `.env.example`
- [ ] `CDP_API_KEY_NAME` / `CDP_API_KEY_PRIVATE_KEY` are the ES256 key — **not** the old Ed25519 one
- [ ] `DATABASE_URL` points at the production database
- [ ] `ALCHEMY_API_KEY` is a Base **Mainnet** endpoint
- [ ] `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_X402_SERVER_URL` point at production
- [ ] `SENTRY_DSN` set if error tracking is on
- [ ] `SOCIAL_DRY_RUN=true` — keep dry-run until content quality is verified
- [ ] `FLYWHEEL_DRY_RUN=true` — keep dry-run until you are ready to burn
- [ ] `TRADING_DRY_RUN=true` and `TRADING_KILL_SWITCH=true` unless live trading is the point

---

### Phase B: Deploy

Production deploys itself. A run syncs `origin/main`, runs the fail-closed guards, builds the app
image locally, rolls the container with Compose, asserts the **running container is the image just
built**, then writes `/root/deploy-preserve/last-deployed-sha`. A red guard or failed health check
leaves the previous container serving and retries on the next tick.

```bash
systemctl list-timers d0xeddev-auto-deploy.timer     # NEXT / LAST
systemctl start --no-block d0xeddev-auto-deploy.service   # don't wait for the tick
tail -f /var/log/d0xeddev-auto-deploy.log
```

⚠️ **Schema migrations are not part of this path.** `prisma migrate deploy` lives only in the
retired `scripts/deploy.sh`. When a commit changes `devio-x402-server/prisma/`, apply it by hand
**before** letting the new image serve:

```bash
cd /root/.hermes/docker-data/D0XEDDEV/devio-x402-server && npx prisma migrate deploy
```

(Wiring this into the deployer is an open decision, not an accident — see drift row 18 in
docs/deployment-architecture.md.)

---

### Phase C: Verify

```bash
npx tsx scripts/smoke-test.ts https://api.d0xeddev.com    # end-to-end against production
curl -s -o /dev/null -w '%{http_code}\n' localhost:4020/health          # 200
curl -s -o /dev/null -w '%{http_code}\n' localhost:5050/health          # 200 (ML, same container)
curl -s -o /dev/null -w '%{http_code}\n' localhost:4020/api/agents/analytics   # 402 = priced + healthy
curl -s -o /dev/null -w '%{http_code}\n' https://api.d0xeddev.com/x402-api/health             # 200
curl -s -o /dev/null -w '%{http_code}\n' https://api.d0xeddev.com/x402-api/admin/dashboard    # 404 = allowlist correct
docker logs --since 15m d0xeddev-app-plane-app-1 2>&1 | grep -icE 'cannot find module|MODULE_NOT_FOUND'   # 0
```

Do not expect all-200 across the whole API: several parametric/POST routes answer 5xx by design, and a
healthy surface mixes 200/402/401/404. Compare the full histogram against the baseline recorded in
[deployment-architecture.md](deployment-architecture.md) rather than spot-checking one URL.

---

### Phase D: Activate live features

> ⚠️ **Manual and intentional.** Nothing below is auto-flipped by a deploy.

#### Social engine (`SOCIAL_DRY_RUN`)

1. Review dry-run output: `journalctl -u d0xeddev-social-listener.service -n 50 --no-pager`
2. When satisfied, set `SOCIAL_DRY_RUN=false` in `.env`
3. Apply: `systemctl restart d0xeddev-social-listener.service` (runs `npm run social:start` from the checkout)
4. Watch the first 5 posts manually on X and any other enabled platform

#### Deflationary flywheel (`FLYWHEEL_DRY_RUN`)

> ⚠️ Turning this off triggers **live on-chain burns**. Re-check the contract and wallet first.

1. `grep FLYWHEEL_CONTRACT_ADDRESS .env`
2. `npx tsx scripts/check-wallet-balance.ts` — the burner needs ETH for gas
3. Set `FLYWHEEL_DRY_RUN=false` in `.env`
4. Apply: `cd /root/.hermes/docker-data/D0XEDDEV && docker compose up -d app`
   — the app plane reads `.env` via `env_file`, so it must be **recreated**; `docker compose restart` will not pick the change up
5. Watch the first burn on [Basescan](https://basescan.org)

#### Governance & staking contracts

The wired path is the npm scripts (they enter `devio-contracts` and use the Ignition modules):

```bash
npm run contracts:deploy:governance    # ignition/modules/Governance.ts + params
npm run contracts:deploy:staking       # ignition/modules/Staking.ts + params
```

(`devio-contracts/scripts/deploy-governor.js` and `deploy-staking.js` exist as older scripts.)

After deployment:

1. Set `DEVIO_GOVERNOR_ADDRESS` and `DEVIO_STAKING_ADDRESS` in `.env`
2. Apply: `cd /root/.hermes/docker-data/D0XEDDEV && docker compose up -d app`
3. Check `https://d0xeddev.com/token/governance`

#### Trading (the money path)

```bash
npm run trading:live:readiness                       # must report overallReady: true (secrets redacted)
TRADING_READINESS_REQUIRED=true ./scripts/env-check.sh
```

Live submission also needs a configured signer and the recorded approval phrase; without them the
report refuses and the engine stays in dry-run. Gate list:
[operations/trading-live-readiness-gates.md](operations/trading-live-readiness-gates.md).

---

### Phase E: Post-activation monitoring

```bash
systemctl status d0xeddev-social-listener.service d0xeddev-dashboard.service
systemctl list-timers d0xeddev-auto-deploy.timer
journalctl -u d0xeddev-social-listener.service -n 50 --no-pager
docker logs --tail 100 d0xeddev-app-plane-app-1
curl -s https://api.d0xeddev.com/x402-api/health
tail -50 /var/log/d0xeddev-auto-deploy.log
```

| Dashboard | URL |
|---|---|
| Revenue | `https://d0xeddev.com/revenue` |
| Token / Flywheel | `https://d0xeddev.com/token` |
| Governance | `https://d0xeddev.com/token/governance` |
| Basescan — DEVIO | `https://basescan.org/token/<DEVIO_TOKEN_ADDRESS>` |
| Basescan — Flywheel burns | `https://basescan.org/address/<FLYWHEEL_CONTRACT_ADDRESS>` |

---

## Rollback Procedure

1. **Revert the dry-run flags** in `.env`: `SOCIAL_DRY_RUN=true`, `FLYWHEEL_DRY_RUN=true`,
   `TRADING_KILL_SWITCH=true`
2. **Apply them**: `systemctl restart d0xeddev-social-listener.service`, then
   `cd /root/.hermes/docker-data/D0XEDDEV && docker compose up -d app`
3. **Check health**: `curl localhost:4020/health` and `curl localhost:5050/health`
4. **Roll back bad code**: [DEPLOY.md §3](DEPLOY.md) — rebuild the known-good commit, or pin a kept
   local tag with `APP_IMAGE=<sha> docker compose up -d`. There is no registry to pull from.
5. **Roll back a Prisma migration** (last resort, manual SQL):
   `cd devio-x402-server && npx prisma migrate resolve --rolled-back <migration-name>`

---

## Emergency Procedures

| Situation | Action |
|---|---|
| Pause DEVIO token transfers | Call `pause()` on `DEVIO.sol` |
| Pause HandoffAnchor | Call `pause()` on `HandoffAnchor.sol` |
| Stop the app plane (API + ML) | `cd /root/.hermes/docker-data/D0XEDDEV && docker compose stop app` |
| Take the public x402 surface offline now | Drop the `/x402-api/` location from the `$x402_plane_ok` map (or set its default to `0`), then `nginx -t && systemctl reload nginx` |
| Halt social posting | `SOCIAL_DRY_RUN=true` + restart `d0xeddev-social-listener.service` |
| Halt flywheel burns | `FLYWHEEL_DRY_RUN=true` + `docker compose up -d app` |
| Halt trading | `TRADING_KILL_SWITCH=true` + `docker compose up -d app` |
| Pause auto-deploys | `systemctl stop d0xeddev-auto-deploy.service` — ⚠️ this also disarms the timer; re-arm with `systemctl start d0xeddev-auto-deploy.timer` and confirm `list-timers` shows a NEXT line |

There is **no** `X402_ENABLED` switch — an earlier revision of this file listed one and it does not
exist in the server. The nginx allowlist is the public kill switch. For contract-level emergencies,
use the deployer wallet through the Hardhat console:

```bash
cd devio-contracts
npx hardhat console --network base
# > const devio = await ethers.getContractAt("DEVIO", "<DEVIO_ADDRESS>")
# > await devio.pause()
```
