# 🚀 D0xedDev Agent Hub — Mainnet Go-Live Runbook

> The definitive checklist for taking D0xedDev from testnet to production on Base Mainnet.

See also: [DEPLOYMENT.md](./DEPLOYMENT.md) for general deployment reference, [TESTING.md](./TESTING.md) for smoke-test instructions, and [GO_LIVE_REHEARSAL.md](./GO_LIVE_REHEARSAL.md) for the non-mutating dry-run rehearsal.

---

## Prerequisites

Before starting the go-live sequence, confirm the following:

- [ ] VPS access with SSH
- [ ] All code merged to `main`
- [ ] `.env` configured with production values (see `.env.example`)
- [ ] PostgreSQL running and `DATABASE_URL` pointing to production DB
- [ ] Redis running (optional — for multi-process rate limiting)
- [ ] Base Mainnet ETH for gas (flywheel wallet + contract deployer)
- [ ] CDP API key in ECDSA P-256 / ES256 format (not Ed25519)
- [ ] `ALCHEMY_API_KEY` set to a valid Base Mainnet endpoint
- [ ] PM2 installed globally: `npm install -g pm2`

---

## Step 0: Dry-Run Rehearsal (Non-Mutating)

Before any real go-live attempt, rehearse the activation checklist without deployment, PM2 restarts, env edits, social posts, provider calls, or on-chain transactions:

```bash
npm run test:go-live-rehearsal
npm run go-live:rehearsal
```

The rehearsal must have no hard blockers before production activation. It is safe to run locally or on the VPS, but local runtime probes may warn when services are not running. See [GO_LIVE_REHEARSAL.md](./GO_LIVE_REHEARSAL.md).

---

## Quick Start (Automated)

```bash
ssh user@your-vps
cd /data/.openclaw/workspace
./scripts/go-live.sh
```

The `go-live.sh` script orchestrates all five phases interactively, prompting for confirmation before each phase and logging everything to `logs/go-live-YYYYMMDD-HHMMSS.log`.

---

## Manual Step-by-Step

### Phase A: Pre-Flight

Verify your environment is production-ready before touching the server.

```bash
./scripts/env-check.sh
```

What to check manually:

- [ ] `.env` exists and is not a copy of `.env.example` with placeholder values
- [ ] `CDP_API_KEY_NAME` and `CDP_API_KEY_PRIVATE_KEY` are set to the ES256 (ECDSA P-256) key — **not** the old Ed25519 key
- [ ] `DATABASE_URL` points to the production PostgreSQL instance
- [ ] `ALCHEMY_API_KEY` is set and the endpoint is for Base Mainnet (`https://base-mainnet.g.alchemy.com/v2/...`)
- [ ] `NEXT_PUBLIC_API_URL` points to your production API (`https://api.d0xeddev.com`)
- [ ] `SENTRY_DSN` is set if error tracking is enabled
- [ ] `SOCIAL_DRY_RUN=true` — keep dry-run enabled until content quality is verified
- [ ] `FLYWHEEL_DRY_RUN=true` — keep dry-run enabled until you are ready to burn

If `env-check.sh` reports failures, fix them before proceeding.

---

### Phase B: Deploy

Pull and deploy the latest code from `main`.

```bash
./scripts/deploy.sh
```

What `deploy.sh` does:

1. `git pull origin main` (aborts if working tree is dirty)
2. `npm ci` for root and `devio-x402-server/` dependencies
3. `pip3 install -r ml/requirements.txt`
4. `prisma migrate deploy` for database migrations
5. `pm2 reload ecosystem.config.js --env production`
6. Health checks on ports 4020 (x402 server) and 5050 (ML inference)

If the deployment fails, fix the reported issue and re-run `deploy.sh`. No rollback is needed unless Prisma migrations were applied — see [Rollback Procedure](#rollback-procedure).

---

### Phase C: Verify

Confirm the mainnet payment flow is live end-to-end.

```bash
./scripts/verify-mainnet.sh
```

What the script checks:

- `.env` configuration completeness
- Health endpoint responses (`/health`)
- Free endpoints (`/api/agents`, `/api/revenue`)
- x402 payment gating (expects `402 Payment Required` on premium endpoints)
- PM2 process statuses

You can also run the full E2E smoke test against your production API:

```bash
npx tsx scripts/smoke-test.ts https://api.d0xeddev.com
```

See [TESTING.md](./TESTING.md) for details on the smoke-test script.

---

### Phase D: Activate Live Features

> ⚠️ **These steps are manual and intentional.** The go-live script will print instructions but will NOT auto-flip these flags. Review content and on-chain setup before activating.

#### Social Engine (`SOCIAL_DRY_RUN`)

1. Review generated content quality in your dry-run logs:
   ```bash
   pm2 logs social-scheduler --lines 50
   ```
2. When satisfied, edit `.env`:
   ```bash
   SOCIAL_DRY_RUN=false
   ```
3. Restart the scheduler:
   ```bash
   pm2 restart social-scheduler
   ```
4. Monitor the first 5 posts manually on X/Twitter and any enabled platforms.

#### Deflationary Flywheel (`FLYWHEEL_DRY_RUN`)

> ⚠️ Enabling this triggers **live on-chain token burns**. Ensure the contract address and wallet are correct first.

1. Verify `FLYWHEEL_CONTRACT_ADDRESS` is set in `.env`:
   ```bash
   grep FLYWHEEL_CONTRACT_ADDRESS .env
   ```
2. Verify `FLYWHEEL_WALLET_PRIVATE_KEY` has ETH for gas:
   ```bash
   npx tsx scripts/check-wallet-balance.ts
   ```
3. Edit `.env`:
   ```bash
   FLYWHEEL_DRY_RUN=false
   ```
4. Restart the server:
   ```bash
   pm2 restart devio-x402-server
   ```
5. Monitor the first burn transaction on [Basescan](https://basescan.org).

#### Governance & Staking Contracts

Deploy the on-chain governance contracts to Base Mainnet:

```bash
# Deploy DevioGovernor (OZ Governor + TimelockControl)
cd devio-contracts
npx hardhat run scripts/deploy-governor.js --network base

# Deploy DevioStaking
npx hardhat run scripts/deploy-staking.js --network base
```

After deployment:

1. Set the deployed addresses in `.env`:
   ```bash
   DEVIO_GOVERNOR_ADDRESS=<deployed-address>
   DEVIO_STAKING_ADDRESS=<deployed-address>
   ```
2. Restart the server:
   ```bash
   pm2 restart devio-x402-server
   ```
3. Verify governance UI at `https://d0xeddev.com/token/governance`.

---

### Phase E: Post-Activation Monitoring

After activating live features, monitor the system:

```bash
# Check PM2 process status
pm2 status

# Tail recent logs for errors
pm2 logs --lines 50

# Re-run health checks
curl https://api.d0xeddev.com/health
curl http://localhost:5050/health

# Revenue dashboard (confirms x402 payments flowing)
# https://d0xeddev.com/revenue
```

Check the following dashboards:

| Dashboard | URL |
|---|---|
| Revenue | `https://d0xeddev.com/revenue` |
| Token / Flywheel | `https://d0xeddev.com/token` |
| Governance | `https://d0xeddev.com/token/governance` |
| Basescan — DEVIO token | `https://basescan.org/token/<DEVIO_TOKEN_ADDRESS>` |
| Basescan — Flywheel burns | `https://basescan.org/address/<FLYWHEEL_CONTRACT_ADDRESS>` |

---

## Rollback Procedure

If anything goes wrong after deployment:

1. **Revert dry-run flags** (if you flipped them):
   ```bash
   # In .env:
   SOCIAL_DRY_RUN=true
   FLYWHEEL_DRY_RUN=true
   ```
2. **Restart all services**:
   ```bash
   pm2 restart all
   ```
3. **Check health endpoints**:
   ```bash
   curl http://localhost:4020/health
   curl http://localhost:5050/health
   ```
4. **Roll back a bad deploy** (if code change caused the issue):
   ```bash
   git revert HEAD
   ./scripts/deploy.sh --restart-only
   ```
5. **Roll back Prisma migration** (last resort — requires manual SQL):
   ```bash
   cd devio-x402-server
   npx prisma migrate resolve --rolled-back <migration-name>
   ```

---

## Emergency Procedures

| Situation | Action |
|---|---|
| Pause DEVIO token transfers | Call `pause()` on `DEVIO.sol` |
| Pause HandoffAnchor | Call `pause()` on `HandoffAnchor.sol` |
| Stop all services immediately | `pm2 stop all` |
| Disable x402 payment gating | Set `X402_ENABLED=false` in `.env` and `pm2 restart devio-x402-server` |
| Revert social posting | Set `SOCIAL_DRY_RUN=true` and `pm2 restart social-scheduler` |
| Revert flywheel burns | Set `FLYWHEEL_DRY_RUN=true` and `pm2 restart devio-x402-server` |

For contract-level emergencies, call the `pause()` function on the relevant contract using the deployer wallet via Hardhat console:

```bash
cd devio-contracts
npx hardhat console --network base
# > const devio = await ethers.getContractAt("DEVIO", "<DEVIO_ADDRESS>")
# > await devio.pause()
```
