# Security Framework Skill

Centralised security utilities for the D0xedDev Agent Hub platform.  
All scripts are written in TypeScript (ethers v6) and live in `skills/security-framework/scripts/`.

---

## Scripts

### `wallet-verifier.ts`

Ethereum wallet signature verification backed by ethers v6.

| Export | Signature | Description |
|--------|-----------|-------------|
| `verifyWalletSignature` | `(message, signature, expectedAddress) => boolean` | Recover the signer of `message` and compare to `expectedAddress` (case-insensitive). |
| `createSignedMessage` | `(message, privateKey) => { signature, address }` | Sign `message` with a private key and return the signature + derived address. |
| `verifyAgentIdentity` | `(agentId, signature, prismaClient) => Promise<boolean>` | Look up agent wallet from the database and verify the signature is from that wallet. |

**Usage example**
```ts
import { verifyWalletSignature } from '../skills/security-framework/scripts/wallet-verifier';

const ok = verifyWalletSignature(
  'devio:agent:register:0xABC...:1712345678',
  '0xsig...',
  '0xABC...'
);
```

---

### `input-validator.ts`

Input validation and sanitisation helpers.

| Export | Signature | Description |
|--------|-----------|-------------|
| `validateEthAddress` | `(address) => boolean` | Validates and checksums an Ethereum address. |
| `validateUuid` | `(id) => boolean` | Validates UUIDv4 format. |
| `sanitizeString` | `(input, maxLength?) => string` | Strips HTML/script tags and enforces max length. |
| `validatePricingUsdc` | `(amount) => boolean` | Must be > 0 with ≤ 6 decimal places. |
| `validateCapabilities` | `(caps) => boolean` | Checks against the whitelist of known capability types. |
| `validateAgentRegistration` | `(body) => { valid, errors }` | Composed validator for agent POST body. |

**Known capability types** (whitelist)
`trading`, `analysis`, `social`, `scam-detection`, `data-fetch`, `notification`, `governance`, `bridge`, `swap`, `nft`, `defi`, `other`

---

### `audit-logger.ts`

Structured audit logging for mutations and security events.  
Currently writes to `console` — Prisma persistence is planned (see upgrade path below).

| Export | Signature | Description |
|--------|-----------|-------------|
| `logMutation` | `(action, actor, target, details) => void` | Log a state-changing operation (create, update, delete). |
| `logSecurityEvent` | `(eventType, details) => void` | Log auth failures, rate-limit hits, invalid input, or suspicious activity. |
| `logApiAccess` | `(method, path, ip, userAgent, statusCode) => void` | Log inbound API requests. |

Every log entry includes a `requestId` (UUID v4) and ISO timestamp.

**Event types for `logSecurityEvent`**
`auth_failure` | `rate_limit` | `invalid_input` | `suspicious_activity`

> **⚠️ Persistence Upgrade Plan:** Console-only logging means security events (auth failures, rate-limit hits, suspicious activity) are lost on process restart or PM2 reload. The planned upgrade path is:
> 1. Add an `AuditLog` model to `devio-x402-server/prisma/schema.prisma` with fields: `id`, `requestId`, `type` (`mutation` | `security` | `access`), `action`, `actor`, `target`, `details` (JSON), `ip`, `userAgent`, `statusCode`, `createdAt`.
> 2. Update `audit-logger.ts` to accept an optional Prisma client and write rows when available, falling back to `console` for backwards compatibility.
> 3. Expose the persisted log via the existing `GET /api/admin/audit-log` endpoint (currently stubs).
> 4. Add a retention policy (e.g. auto-purge entries older than 90 days) to keep the table bounded.
>
> Until this upgrade lands, treat audit logs as best-effort diagnostics only — do NOT rely on them for compliance or incident response.

---

### `rate-limiter.ts`

Express middleware with Redis-backed production mode and an in-memory fallback.

| Export | Signature | Description |
|--------|-----------|-------------|
| `createRateLimiter` | `(options) => RequestHandler` | Create rate-limit middleware with configurable window/request cap and optional Redis store. |
| `cleanupExpiredEntries` | `() => void` | Remove stale in-memory window entries; no-op for Redis because TTL handles expiry. |
| `RedisRateLimitStore` | `(url) => RateLimitStore` | Multi-process store using Redis sorted sets and key TTLs. |
| `InMemoryRateLimitStore` | `() => RateLimitStore` | Single-process/dev fallback. Do not rely on it across PM2 clusters or multiple instances. |

**Options**
```ts
interface RateLimiterOptions {
  windowMs: number;           // Time window in milliseconds (e.g. 60_000)
  maxRequests: number;        // Max requests per window per key
  keyGenerator?: (req) => string; // Defaults to req.ip
  redisUrl?: string;          // Defaults to process.env.REDIS_URL, then in-memory fallback
}
```

Responds with `HTTP 429` and a `Retry-After` header when the limit is exceeded. For production/multi-process deployments, set `REDIS_URL` and ensure `ioredis` is installed as a direct dependency.

---

### `rate-limit.js` (server middleware)

The Express server uses its own standalone rate-limiter middleware at `devio-x402-server/middleware/rate-limit.js`. This module is imported by `index.js` and must be cleaned up on graceful shutdown.

| Export | Signature | Description |
|--------|-----------|-------------|
| `checkRateLimit` | `(ip, maxRequests?, windowMs?, res?) => boolean` | Check if an IP is within its rate-limit window. Returns `true` if allowed. |
| `cleanupRateLimiter` | `() => void` | Stop the background cleanup timer and clear all rate-limit state. **Call this during graceful server shutdown** (e.g. in `SIGTERM`/`SIGINT` handlers) to avoid dangling timers and memory leaks. |

**Usage in graceful shutdown**
```js
import { cleanupRateLimiter } from './middleware/rate-limit.js';

process.on('SIGTERM', () => {
  server.close(() => {
    cleanupRateLimiter(); // stops background timer, clears state
    process.exit(0);
  });
});
```

---

## Integration

To use these utilities in the Express server (JavaScript), import from the compiled output or use `tsx`:

```js
// devio-x402-server/routes/agents.js
import { validateAgentRegistration } from '../../skills/security-framework/scripts/input-validator.js';
import { logMutation, logSecurityEvent } from '../../skills/security-framework/scripts/audit-logger.js';
```

Or see `devio-x402-server/lib/security-utils.js` for a pre-compiled JavaScript shim.
