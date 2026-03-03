# x402-server - Payment-Gated API Server

**Purpose:** Monetize the D0xedDev Agent Hub via the x402 payment protocol on Base Mainnet.

**Author:** D0xedDev  
**Version:** 1.0.0  
**Status:** Production-ready 🟢

---

## Overview

This skill provides a full Express.js server implementing the x402 payment protocol for creating payment-gated API endpoints. Perfect for monetizing agent services, data feeds, and premium content on Base L2.

**Key Features:**
- ✅ Payment-gated API endpoints (USDC on Base Mainnet)
- ✅ CDP facilitator integration with JWT authentication (uses `cdp-auth` skill)
- ✅ EVM exact payment scheme for reliable on-chain verification
- ✅ Programmable start/stop/status management
- ✅ Free health check and info endpoints

---

## Installation

This skill requires the x402 protocol packages:

```bash
npm install @x402/express @x402/evm @x402/core express
```

**Dependencies:** Already installed in main `package.json`.

---

## Usage

### Start the Server (CLI)

```bash
npx tsx skills/x402-server/scripts/start-server.ts
```

**Default Port:** 4020 (customizable via `X402_SERVER_PORT` env var)

---

### Server Endpoints

**Protected (Payment Required):**
- `GET /api/hub-data` → 0.01 USDC - Hub data feed
- `GET /api/agent-intel` → 0.05 USDC - Deep chain analysis

**Free:**
- `GET /` → Server info and endpoint list
- `GET /health` → Health check

---

### Programmatic Usage

```typescript
import { startX402Server, stopX402Server, getX402Status } from './skills/x402-server/scripts/server-manager.js';

// Start server
await startX402Server({ port: 4020 });

// Check status
const status = await getX402Status();
console.log('Server running:', status.running);

// Stop server
await stopX402Server();
```

---

## Configuration

### Environment Variables

```bash
X402_SERVER_PORT=4020                    # Server port (default: 4020)
X402_PAYMENT_ADDRESS=0x...               # Payment recipient address (your wallet)
X402_NETWORK=testnet                     # Network: 'testnet' (Base Sepolia) or 'mainnet' (Base Mainnet)
```

**Network Support:**
- **Base Sepolia (testnet)**: ✅ WORKING - Public facilitator, no auth required (default)
- **Base Mainnet**: ✅ WORKING - CDP facilitator with ECDSA P-256 JWT authentication

**CDP JWT Auth:** Mainnet requires `cdp-auth` skill (`CDP_API_KEY.json` or `CDP_JWT_*` env vars). Key MUST be ECDSA P-256 (ES256) — Ed25519 keys cause 401 errors.

---

## Payment Flow

1. Client requests protected endpoint (e.g., `GET /api/hub-data`)
2. Server returns 402 Payment Required with payment details
3. Client pays 0.01 USDC on Base Sepolia (testnet) or Base Mainnet
4. x402 facilitator verifies payment on-chain
5. Server returns protected data

**Testnet (Default):**
- Network: Base Sepolia (CAIP-2: `eip155:84532`)
- Facilitator: https://www.x402.org/facilitator (public, no auth)
- Status: ✅ WORKING

**Mainnet:**
- Network: Base Mainnet (CAIP-2: `eip155:8453`)
- Token: USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`)
- Facilitator: https://api.cdp.coinbase.com/platform/v2/x402 (requires CDP JWT)
- Status: ✅ WORKING (requires ECDSA P-256 key — Ed25519 will NOT work)

---

## Files

- `SKILL.md` - This documentation
- `scripts/server.ts` - Main Express server (refactored from `devio-x402-server/`)
- `scripts/start-server.ts` - CLI tool to start the server
- `scripts/server-manager.ts` - Programmatic API for server management

---

## Changelog

**v1.0.0** (2026-02-18)
- Initial release
- Refactored from standalone `devio-x402-server/`
- Integrated `cdp-auth` skill for JWT generation
- Added programmatic server management API

---

## Related Skills

- `cdp-auth` - Used for CDP facilitator authentication
- `blockchain-utils` - Future integration for wallet balance checks

---

**Built with 🟦 by D0xedDev on Base**
