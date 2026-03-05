# 🧪 D0xedDev Agent Hub — Testing Guide

> Phase 18 — E2E Smoke Test Suite + Production Deploy Validator

This document explains the test infrastructure added in Phase 18: how to run the end-to-end API smoke tests locally and in CI, how to validate a production deployment, and how to keep coverage up-to-date as new endpoints are added.

---

## Overview

| Script | Purpose |
|---|---|
| `scripts/smoke-test.ts` | E2E API smoke test — tests every endpoint on a live server |
| `scripts/validate-deploy.sh` | Post-deploy VPS validator — services, SSL, DB, disk, smoke test |

Neither script requires a local database connection. The smoke test only hits HTTP endpoints.

---

## Running Smoke Tests Locally

### Prerequisites

- Node.js 20+
- The Express server running (`node devio-x402-server/index.js` or `pm2 start ecosystem.config.js`)

### Run against localhost

```bash
# Start the server (one terminal)
cd devio-x402-server
node index.js

# Run smoke tests (another terminal, from repo root)
npx tsx scripts/smoke-test.ts
# Or explicitly:
npx tsx scripts/smoke-test.ts http://localhost:4020
```

### Run against production

```bash
npx tsx scripts/smoke-test.ts https://api.d0xeddev.com
```

### Verbose mode

Print full response bodies for debugging:

```bash
npx tsx scripts/smoke-test.ts http://localhost:4020 --verbose
```

### Exit codes

| Code | Meaning |
|---|---|
| `0` | All tests passed |
| `1` | One or more tests failed (or server unreachable) |

---

## What the Smoke Test Checks

### 📋 Free Endpoints (expect HTTP 200)

| Endpoint | Expected | Shape check |
|---|---|---|
| `GET /` | 200 | `endpoints` key present |
| `GET /health` | 200 | `status` key present |
| `GET /api/trading/stats` | 200 | `openPositionCount` key present |
| `GET /api/agents` | 200 | Response is JSON |
| `GET /api/tasks/count` | 200 | `total` key present |
| `GET /api/revenue` | 200 or 503 | Response is JSON |
| `GET /api/governance/stats` | 200 | `deployed` key present |
| `GET /api/staking/stats` | 200 | `deployed` key present |

### 🔒 Premium Endpoints (expect HTTP 402)

These verify the x402 payment middleware is correctly gating access:

| Endpoint | Price |
|---|---|
| `GET /api/hub-data` | 0.01 USDC |
| `GET /api/agent-intel` | 0.05 USDC |
| `GET /api/trading/positions` | 0.02 USDC |
| `GET /api/trading/signals` | 0.01 USDC |
| `POST /api/scam-score` | 0.01 USDC |
| `GET /api/tasks` | 0.02 USDC |
| `GET /api/collaborations` | 0.01 USDC |
| `GET /api/social/analytics` | 0.02 USDC |
| `GET /api/social/generate` | 0.05 USDC |
| `GET /api/ml/model-stats` | 0.02 USDC |
| `GET /api/agents/directory/premium` | 0.03 USDC |
| `GET /api/agents/analytics` | 0.05 USDC |

### 🛡️ Error Handling

| Scenario | Expected |
|---|---|
| `GET /api/agents/not-a-real-uuid` | 404 or 402 |
| `POST /api/agents` with empty body | 400 |
| `GET /api/staking/position` (no wallet param) | 400 |
| `PATCH /api/tasks/nonexistent-id/handoff` | 400, 401, or 404 |
| `GET /api/this-does-not-exist` | 404 |

---

## Running the Deploy Validator on VPS

The deploy validator is a bash script that checks the full production environment. Run it **on the VPS** after every deployment.

```bash
# From the repo root on the VPS
chmod +x scripts/validate-deploy.sh
./scripts/validate-deploy.sh
```

### What it checks

1. **Environment variables** — `X402_PAYMENT_ADDRESS`, `ALCHEMY_API_KEY`, `DATABASE_URL`, `CDP_JWT_API_KEY_NAME`, `CDP_JWT_API_KEY_SECRET` are all set
2. **PM2 processes** — `x402-server` and `ml-server` are both `online`
3. **Express server** — responds on `localhost:4020/health`
4. **ML server** — responds on `localhost:5001/health`
5. **Nginx** — config is valid, service is active
6. **HTTPS proxy** — `https://api.d0xeddev.com/health` responds
7. **SSL certificate** — valid and not expiring within 7 days
8. **Postgres** — connection test via Prisma
9. **Disk space** — warns if less than 10% free
10. **E2E smoke tests** — runs `scripts/smoke-test.ts` against localhost

### Configuration

Override defaults via environment variables:

```bash
EXPRESS_PORT=4020 ML_PORT=5001 API_DOMAIN=api.d0xeddev.com ./scripts/validate-deploy.sh
```

---

## CI Integration

The CI pipeline (`.github/workflows/ci.yml`) includes an `e2e-smoke` job that:

1. **TypeScript syntax check** — validates `smoke-test.ts` compiles
2. **Bash syntax check** — validates `validate-deploy.sh` with `bash -n`
3. **Endpoint coverage check** — cross-validates that every endpoint in `ENDPOINT_PRICING` (from `devio-x402-server/lib/utils.js`) is covered by the smoke test. This prevents drift when new endpoints are added.
4. **Structure check** — verifies required test arrays and patterns are present in the script

Note: the CI job does not _execute_ the smoke test against a running server (no database is available in CI). It validates the scripts themselves are correct.

---

## Adding Tests for New Endpoints

When you add a new API route to `devio-x402-server/`, update the smoke test to maintain coverage.

### If the endpoint is x402-gated

1. Add it to `ENDPOINT_PRICING` in `devio-x402-server/lib/utils.js` (required for payment gating)
2. Add a test case to `PREMIUM_ENDPOINT_TESTS` in `scripts/smoke-test.ts`:

```typescript
{
  name:           'My new endpoint (x402)',
  endpoint:       '/api/my-new-endpoint',
  method:         'GET',          // or POST
  expectedStatus: 402,
},
```

### If the endpoint is free (no payment required)

Add a test case to `FREE_ENDPOINT_TESTS`:

```typescript
{
  name:           'My new free endpoint',
  endpoint:       '/api/my-new-endpoint',
  method:         'GET',
  expectedStatus: 200,
  bodyKeys:       ['expectedKey'],  // optional shape check
},
```

### If it has custom error behaviour

Add a test case to `ERROR_HANDLING_TESTS`:

```typescript
{
  name:           'My endpoint — missing param',
  endpoint:       '/api/my-new-endpoint',
  method:         'GET',
  expectedStatus: 400,
},
```

### CI enforcement

The CI job will fail if any endpoint in `ENDPOINT_PRICING` is not covered by the smoke test. This prevents the test suite from falling out of sync with the actual API.

---

## Related Files

| File | Purpose |
|---|---|
| `scripts/smoke-test.ts` | E2E smoke test runner |
| `scripts/validate-deploy.sh` | Production deploy validator |
| `devio-x402-server/lib/utils.js` | `ENDPOINT_PRICING` — source of truth for gated endpoints |
| `lib/x402-config.ts` | `X402_ENDPOINTS` — frontend endpoint config |
| `scripts/test-rate-limits.sh` | Nginx rate limiting tests |
| `devio-contracts/test/` | Hardhat unit tests for Solidity contracts |
| `.github/workflows/ci.yml` | CI pipeline (includes `e2e-smoke` job) |

---

**Built with 🟦 by D0xedDev — Charming all, censoring none.** 🦞💙😎
