# Dry-Run Go-Live Rehearsal

Use this rehearsal before any real production go-live run. It exercises the activation checklist without deploying, restarting services, changing `.env`, posting to social platforms, calling paid visual providers, or submitting on-chain transactions.

## Safety contract

`npm run go-live:rehearsal` is intentionally non-mutating:

- Does **not** call `scripts/deploy.sh`.
- Does **not** reload or restart PM2.
- Does **not** run Prisma migrations.
- Does **not** edit `.env` files.
- Does **not** flip `SOCIAL_DRY_RUN`, `FLYWHEEL_DRY_RUN`, `FARCASTER_DRY_RUN`, `MOLTBOOK_DRY_RUN`, or paid visual provider gates.
- Does **not** post, cast, send Moltbook updates, or burn tokens.
- Does **not** print secret values. It only reports whether safety gates are present/closed.

## Commands

```bash
# Static contract test for the rehearsal script itself
npm run test:go-live-rehearsal

# Rehearsal against the default public API origin
npm run go-live:rehearsal

# Rehearsal against a custom API origin
API_ORIGIN=https://api.d0xeddev.com npm run go-live:rehearsal
```

The rehearsal writes logs under `logs/rehearsal/`, which should remain local runtime output and should not be committed.

## What the rehearsal checks

1. **Source-control readiness**
   - Confirms the repo and current commit.
   - Warns if not on `main`.
   - Warns if tracked modifications exist because the real deploy script aborts on a dirty tree.

2. **Static script syntax**
   - `bash -n scripts/go-live.sh`
   - `bash -n scripts/deploy.sh`
   - `bash -n scripts/env-check.sh`
   - `bash -n scripts/verify-mainnet.sh`
   - `bash -n scripts/validate-deploy.sh`
   - `npx --no-install tsx scripts/smoke-test.ts --help`

3. **Dry-run/live-write gates**
   - Inspects `.env` and `devio-x402-server/.env` if present.
   - Blocks if any rehearsal-dangerous live gates are already enabled:
     - `SOCIAL_DRY_RUN=false`
     - `FLYWHEEL_DRY_RUN=false`
     - `FARCASTER_DRY_RUN=false`
     - `MOLTBOOK_DRY_RUN=false`
     - `VISUAL_MEDIA_PROVIDER_CALLS_ENABLED=true`
     - `VISUAL_MEDIA_PROVIDER_APPROVED=APPROVE VISUAL GENERATION`
     - `SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION`

4. **Frontend probe**
   - Verifies the public frontend returns a redirect/success status.

5. **Public API TLS + health proof**
   - Retrieves the TLS certificate for `API_ORIGIN` and requires the SAN to include the API host.
   - Calls `${API_ORIGIN}/health` and requires HTTP 200 with a JSON `"status"` marker.
   - If this fails, do not claim public API/x402 production readiness yet.

6. **Optional local runtime probes**
   - Checks `localhost:4020/health` and `localhost:5050/health` if running on the runtime host.
   - These are warnings off-host, not blockers.

7. **Manual activation rehearsal**
   - Prints the live activation plan while keeping every live-write flag closed.

## Interpreting results

- **Exit 0:** no hard blockers found. You may proceed to the real go-live checklist only after admin approval.
- **Exit 1:** one or more blockers remain. Do not run live activation.
- **Warnings:** review before real activation; some are expected when running locally instead of the VPS.


## Current rehearsal result — 2026-05-19 UTC

A dry-run rehearsal was executed from the feature branch after this script was added. The script behaved as intended and blocked go-live. Hard blockers observed:

- Local env had `SOCIAL_DRY_RUN=false`; rehearsal requires it closed unless intentionally doing real activation.
- Local env had `SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION`; rehearsal requires the hard approval token absent.
- `api.d0xeddev.com` TLS certificate SAN did not include `api.d0xeddev.com` — observed cert was for `admin.d0xeddev.com`.
- `https://api.d0xeddev.com/health` did not return verified Express JSON health.

Warnings from running on a feature branch/local host are expected: not on `main`, tracked modifications present, and localhost services not running. Run again on `main`/VPS after merging and before real activation.

## Real go-live remains manual

After a clean rehearsal, the real activation path is still:

```bash
ssh user@your-vps
cd /data/.openclaw/workspace
./scripts/go-live.sh
```

Keep Phase D manual. Live social posting, platform cross-posting, visual provider calls, and flywheel burns require explicit approval and runtime verification.
