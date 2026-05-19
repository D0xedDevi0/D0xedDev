# 🧪 D0xedDev Agent Hub — Testing Guide

> This document covers all test suites: x402 server integration tests, E2E smoke tests, and the production deploy validator.

---

## Table of Contents

1. [x402 Server Integration Tests](#x402-server-integration-tests)
2. [E2E Smoke Tests](#e2e-smoke-tests)
3. [Production Deploy Validator](#running-the-deploy-validator-on-vps)
4. [CI Pipeline](#ci-integration)
5. [Adding Tests for New Endpoints](#adding-tests-for-new-endpoints)

---

## x402 Server Integration Tests

The `devio-x402-server/` directory has a full integration test suite using **Vitest** and **supertest**. Tests run without a live database or blockchain connection — all external dependencies are mocked.

### Running Locally

```bash
cd devio-x402-server

# Run all tests once
npm test

# Watch mode (re-runs on file changes)
npm run test:watch

# Run with coverage report
npm run test:coverage
```

Coverage reports are written to `devio-x402-server/coverage/` in HTML, JSON, and text formats.

### Test Structure

```
devio-x402-server/
├── test/
│   ├── helpers/
│   │   ├── setup.ts        # Global setup — loads .env.test before tests run
│   │   ├── fixtures.ts     # Shared test data (mock agents, tasks, wallet addresses)
│   │   └── mocks.ts        # Reusable vi.mock() factory functions
│   ├── health.test.ts      # GET / and GET /health endpoint tests
│   ├── x402-payment.test.ts # x402 payment flow (402 responses, payment headers)
│   ├── auth.test.ts        # Admin ECDSA wallet signature authentication
│   ├── rate-limit.test.ts  # In-memory rate limiter (unit + HTTP integration)
│   ├── api-endpoints.test.ts # Free and gated API endpoint tests + CORS
│   └── middleware.test.ts  # corsMiddleware, securityHeaders, errorHandler
├── .env.test               # Test-only environment variables (safe to commit)
└── vitest.config.js        # Vitest configuration
```

### Test Suites

| File | What it tests |
|---|---|
| `health.test.ts` | Health endpoint returns 200 with status/uptime/network; root returns server info |
| `x402-payment.test.ts` | Protected endpoints return 402; 402 body includes x402Version + accepts; X-Payment header bypasses gate |
| `auth.test.ts` | Admin ECDSA signature verification: missing sig → 401, wrong wallet → 403, expired ts → 401, valid sig → 200 |
| `rate-limit.test.ts` | checkRateLimit allows/blocks requests; sets X-RateLimit-* headers; different IPs have independent limits |
| `api-endpoints.test.ts` | Free endpoints return 200 without payment; gated endpoints return 402; CORS headers; 404/400 handling |
| `middleware.test.ts` | CORS origins, preflight, securityHeaders (CSP, HSTS, X-Frame-Options), errorHandler returns 500 JSON |

### Mocking External Dependencies

All tests mock external services to avoid real network calls. The pattern is:

```typescript
// In your test file — MUST be at the top before any imports of code that
// transitively imports config.js (otherwise env-var throws at load time).
vi.mock('../config.js', () => ({
  NETWORK: 'eip155:84532',
  payTo: '0xdeadbeef...',
  ADMIN_WALLET: '0xabcdef...',
  networkConfig: { name: 'Test', requiresAuth: false, ... },
  // ... other exports
}));

// Mock Prisma — use vi.hoisted() so it's available in vi.mock() factories
const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    agent: { findMany: vi.fn().mockResolvedValue([]), ... },
  },
}));
vi.mock('../lib/prisma.js', () => ({ default: prismaMock }));
```

> **Important**: `vi.mock()` is hoisted before imports. If you need to reference a variable inside a `vi.mock()` factory, create it with `vi.hoisted()` first. Importing values from other modules won't work inside `vi.mock()` factories directly.

### Adding New Tests

1. Create a new file in `devio-x402-server/test/` with a `.test.ts` extension
2. Mock `config.js` at the top (required for any route that imports it)
3. Mock any other external modules your route uses (Prisma, third-party APIs)
4. Use `supertest` for HTTP-level testing:

```typescript
import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import supertest from 'supertest';

vi.mock('../config.js', () => ({ /* ... */ }));

import myRoutes from '../routes/my-routes.js';

describe('My new routes', () => {
  const app = express();
  app.use(express.json());
  app.use('/api', myRoutes);

  it('GET /api/my-endpoint returns 200', async () => {
    const res = await supertest(app).get('/api/my-endpoint');
    expect(res.status).toBe(200);
  });
});
```

### Coverage Requirements

The test suite enforces minimum 40% coverage on routes, middleware, and lib modules. To check coverage locally:

```bash
cd devio-x402-server && npm run test:coverage
```

---

## E2E Smoke Tests

> Phase 18 — E2E Smoke Test Suite + Production Deploy Validator

| Script | Purpose |
|---|---|
| `scripts/smoke-test.ts` | E2E API smoke test — tests every endpoint on a live server |
| `scripts/validate-deploy.sh` | Post-deploy VPS validator — services, SSL, DB, disk, smoke test |
| `scripts/go-live-rehearsal.sh` | Non-mutating go-live rehearsal — syntax, gate, TLS, and health checks before real activation |
| `scripts/test-go-live-rehearsal.ts` | Static contract test proving the rehearsal does not contain deploy/restart/live-write side effects |

Neither smoke testing nor the rehearsal requires a local database connection. The smoke test only hits HTTP endpoints; the rehearsal inspects source, safety gates, public TLS/health, and optional local runtime health.

### Running Smoke Tests Locally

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

### Dry-run go-live rehearsal

```bash
# Static no-side-effect contract
npm run test:go-live-rehearsal

# Non-mutating checklist rehearsal
npm run go-live:rehearsal
```

If the rehearsal reports API TLS/health blockers, do not claim public API/x402 production readiness yet.

### Verbose mode

```bash
npx tsx scripts/smoke-test.ts http://localhost:4020 --verbose
```

---

## Running the Deploy Validator on VPS

```bash
chmod +x scripts/validate-deploy.sh
./scripts/validate-deploy.sh
```

### What it checks

1. **Environment variables** — `X402_PAYMENT_ADDRESS`, `DATABASE_URL`, etc.
2. **PM2 processes** — `x402-server` and `ml-server` are both `online`
3. **Express server** — responds on `localhost:4020/health`
4. **ML server** — responds on `localhost:5001/health`
5. **Nginx** — config valid, service active
6. **HTTPS proxy** — `https://api.d0xeddev.com/health` responds
7. **SSL certificate** — valid, not expiring within 7 days
8. **Postgres** — connection test via Prisma
9. **Disk space** — warns if < 10% free
10. **E2E smoke tests** — runs `scripts/smoke-test.ts` against localhost

---

## CI Integration

### x402 Server Tests (`.github/workflows/x402-server-tests.yml`)

Triggers on push/PR when `devio-x402-server/**` files change. Runs:
1. `npm ci` — install dependencies
2. `npm test` — run all 74 integration tests
3. `npm run test:coverage` — generate coverage report
4. Uploads coverage artifact (retained 7 days)

### Main CI (`.github/workflows/ci.yml`)

Runs frontend lint/typecheck, server smoke-test validation, multi-agent schema tests, and ML Python syntax check on every push to `main`/`develop`.

---

## Adding Tests for New Endpoints

### x402-gated endpoint

1. Add to `ENDPOINT_PRICING` in `devio-x402-server/lib/utils.js`
2. Add to `middleware/x402-payment.js` config
3. Add an integration test in `devio-x402-server/test/api-endpoints.test.ts` or create a new `test/*.test.ts` file
4. Add to `PREMIUM_ENDPOINT_TESTS` in `scripts/smoke-test.ts`

### Free endpoint

1. Add route handler in the appropriate `devio-x402-server/routes/*.js` file
2. Register the route in `devio-x402-server/index.js` BEFORE `app.use(x402PaymentMiddleware)`
3. Add an integration test for the route
4. Add to `FREE_ENDPOINT_TESTS` in `scripts/smoke-test.ts`

---

## Related Files

| File | Purpose |
|---|---|
| `devio-x402-server/test/` | x402 server integration tests (vitest + supertest) |
| `devio-x402-server/vitest.config.js` | Vitest configuration |
| `devio-x402-server/.env.test` | Test environment variables (safe to commit) |
| `scripts/smoke-test.ts` | E2E smoke test runner |
| `scripts/validate-deploy.sh` | Production deploy validator |
| `scripts/go-live-rehearsal.sh` | Dry-run go-live rehearsal |
| `scripts/test-go-live-rehearsal.ts` | Rehearsal no-side-effect contract test |
| `devio-x402-server/lib/utils.js` | `ENDPOINT_PRICING` — source of truth for gated endpoints |
| `devio-contracts/test/` | Hardhat unit tests for Solidity contracts |
| `.github/workflows/x402-server-tests.yml` | x402 server test CI workflow |
| `.github/workflows/ci.yml` | Main CI pipeline |

---

**Built with 🟦 by D0xedDev — Charming all, censoring none.** 🦞💙😎
