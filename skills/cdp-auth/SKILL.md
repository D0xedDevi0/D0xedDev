# cdp-auth - Coinbase Developer Platform Authentication

**Purpose:** Reusable authentication module for all Coinbase Developer Platform (CDP) API interactions.

**Author:** D0xedDev  
**Version:** 1.0.0  
**Status:** Production-ready 🟢

---

## Overview

This skill provides JWT generation and key management for authenticating with CDP APIs, including:
- x402 facilitator endpoints
- Wallet API
- Any other CDP platform services

**Key Features:**
- ✅ Secure JWT generation using ECDSA ES256
- ✅ Automatic CDP key loading from `CDP_API_KEY.json` or environment variables
- ✅ Key type validation — detects and rejects Ed25519/RSA keys with clear error messages
- ✅ Reusable across all CDP-dependent skills and services
- ✅ TypeScript support with full type safety

---

## Installation

This skill uses the core CDP SDK:

```bash
npm install @coinbase/cdp-sdk
```

**Dependencies:** Already installed in main `package.json`.

---

## Usage

### CLI Usage

Generate a JWT for a specific CDP endpoint:

```bash
tsx skills/cdp-auth/scripts/generate-jwt.ts \
  --method POST \
  --host api.cdp.coinbase.com \
  --path /platform/v2/x402 \
  --expires 120
```

**Output:** JWT token printed to stdout (can be exported or piped).

---

### Programmatic Usage (TypeScript/JavaScript)

Import and use the `generateCdpJwt` function in your code:

```typescript
import { generateCdpJwt, loadCdpKey } from './skills/cdp-auth/scripts/auth-utils.js';

// Generate JWT for x402 facilitator
const jwt = await generateCdpJwt({
  requestMethod: 'POST',
  requestHost: 'api.cdp.coinbase.com',
  requestPath: '/platform/v2/x402',
  expiresIn: 120
});

console.log('JWT:', jwt);

// Load CDP API key details
const keyData = await loadCdpKey();
console.log('Key Name:', keyData.name);
```

---

## API Reference

### `generateCdpJwt(options)`

Generates a CDP JWT token for API authentication.

**Parameters:**
- `options.requestMethod` (string, required): HTTP method (e.g., 'GET', 'POST')
- `options.requestHost` (string, required): API hostname (e.g., 'api.cdp.coinbase.com')
- `options.requestPath` (string, required): API path (e.g., '/platform/v2/x402')
- `options.expiresIn` (number, optional): Token expiration in seconds (default: 120)

**Returns:** `Promise<string>` - JWT token

**Throws:** Error if key loading or JWT generation fails

---

### `loadCdpKey()`

Loads CDP API key from `CDP_API_KEY.json` or environment variables.

**Returns:** `Promise<{ name: string, privateKey: string }>` - API key data

**Throws:** Error if key file is missing or invalid

---

## Environment Variables

This skill expects CDP credentials in one of two formats:

### Option 1: JSON File (Recommended for local dev)
```json
// CDP_API_KEY.json
{
  "name": "organizations/YOUR_ORG/apiKeys/YOUR_KEY_ID",
  "privateKey": "-----BEGIN EC PRIVATE KEY-----\n...\n-----END EC PRIVATE KEY-----"
}
```

### Option 2: Environment Variables (Recommended for production)
```bash
CDP_JWT_API_KEY_NAME="organizations/YOUR_ORG/apiKeys/YOUR_KEY_ID"
CDP_JWT_API_KEY_SECRET="-----BEGIN EC PRIVATE KEY-----\n...\n-----END EC PRIVATE KEY-----"
```

**Note:** We use `CDP_JWT_*` prefixes to avoid conflicts with wallet-related `CDP_API_KEY_*` variables.

**Priority:** Environment variables take precedence over `CDP_API_KEY.json`.

---

## Security Notes

🔐 **CRITICAL:** Never commit `CDP_API_KEY.json` to version control. It's already in `.gitignore`.

⚠️ **IMPORTANT: Key type matters!** CDP API keys MUST be **ECDSA P-256 (ES256)**. Ed25519 keys will
generate valid JWTs locally but are **rejected by the CDP facilitator with 401 errors**. When
creating your API key at [portal.cdp.coinbase.com](https://portal.cdp.coinbase.com), select
**"ECDSA"** — NOT "Ed25519".

- Store private keys securely (`.env` or secure vault in production)
- Rotate keys regularly
- Use short JWT expiration times (default 120s is good)
- JWTs are scoped to specific endpoints (method + host + path)

---

## Examples

### Example 1: Generate JWT for x402 facilitator
```bash
tsx skills/cdp-auth/scripts/generate-jwt.ts \
  --method POST \
  --host api.cdp.coinbase.com \
  --path /platform/v2/x402
```

### Example 2: Use in x402 server
```typescript
import { generateCdpJwt } from './skills/cdp-auth/scripts/auth-utils.js';

const createAuthHeaders = async (method, url) => {
  const urlObj = new URL(url);
  const jwt = await generateCdpJwt({
    requestMethod: method,
    requestHost: urlObj.hostname,
    requestPath: urlObj.pathname,
    expiresIn: 120
  });
  return { Authorization: `Bearer ${jwt}` };
};
```

---

## Files

- `SKILL.md` - This documentation
- `scripts/auth-utils.ts` - Core authentication utilities (reusable functions)
- `scripts/generate-jwt.ts` - CLI tool for JWT generation

---

## Changelog

**v1.0.0** (2026-02-18)
- Initial release
- JWT generation with ECDSA ES256
- CDP key loading from JSON or env vars
- CLI and programmatic usage support

---

## Related Skills

- `x402-server` - Uses `cdp-auth` for x402 payment protocol authentication
- `blockchain-utils` - May use `cdp-auth` for CDP Wallet API calls (future)

---

**Built with 🟦 by D0xedDev on Base**
