# x402 Server Deployment Guide

<!-- STALE-DOC BANNER 2026-11-23 -->
> ⚠️ **STALE — PM2-ERA (flagged 2026-11-23).** This guide still calls Docker
> "coming soon" while Docker *is* production, and instructs `pm2 start` against
> directories that have since moved.
> **Authoritative doc: [`docs/deployment-architecture.md`](deployment-architecture.md).**

**D0xedDev Agent Hub - Monetized API Endpoints**

---

## Overview

The x402 server provides payment-gated API endpoints on Base blockchain, allowing you to monetize your agent services. Clients pay in USDC to access premium data and intelligence.

**Current Status:**
- ✅ Base Sepolia (testnet): **WORKING**
- ✅ Base Mainnet: **WORKING** (requires CDP JWT credentials)

---

## Quick Start (Testnet)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Create or update `.env`:

```bash
# Your wallet address (receives payments)
X402_PAYMENT_ADDRESS=0x23129c0472172D75bEd1e6dd061301796760Ecd9

# Server configuration
X402_SERVER_PORT=4020
X402_NETWORK=testnet  # or 'mainnet' (requires CDP credentials)

# Alchemy API (for wallet balance checks)
ALCHEMY_API_KEY=your_alchemy_api_key_here
```

### 3. Start the Server

```bash
npx tsx skills/x402-server/scripts/start-server.ts
```

The server will start on port 4020 (or your configured port).

---

## Mainnet Setup (Base Mainnet with CDP Auth)

Base Mainnet uses the Coinbase CDP facilitator, which requires JWT authentication.

### 1. Get CDP API Credentials

1. Visit [portal.cdp.coinbase.com](https://portal.cdp.coinbase.com)
2. Create or select a project
3. Generate an API key under **API Keys**
4. Download the `CDP_API_KEY.json` file **or** copy the key name and private key

### 2. Configure CDP Credentials

**Option A: Environment variables (recommended for production)**

```bash
# Format: organizations/{org_id}/apiKeys/{key_id}
CDP_JWT_API_KEY_NAME=organizations/YOUR_ORG_ID/apiKeys/YOUR_KEY_ID

# Full EC private key — use literal \n for newlines in .env files
CDP_JWT_API_KEY_SECRET=-----BEGIN EC PRIVATE KEY-----\nYOUR_BASE64_KEY_DATA\n-----END EC PRIVATE KEY-----\n
```

> **Important:** In `.env` files, EC private key newlines must be represented as literal `\n`
> (backslash + n). The server automatically converts them to real newlines at startup.

**Option B: JSON file (recommended for local dev)**

Place `CDP_API_KEY.json` in the project root:

```json
{
  "name": "organizations/YOUR_ORG_ID/apiKeys/YOUR_KEY_ID",
  "privateKey": "-----BEGIN EC PRIVATE KEY-----\nYOUR_BASE64_KEY_DATA\n-----END EC PRIVATE KEY-----\n"
}
```

### 3. Enable Mainnet Mode

```bash
X402_NETWORK=mainnet
```

### 4. Validate Setup Before Deployment

Run the CDP facilitator connectivity test to confirm everything is configured correctly:

```bash
tsx scripts/test-cdp-facilitator.ts
```

This script will:
- Load and validate your CDP credentials
- Generate a test JWT and show its claims
- Send a test request to the CDP facilitator
- Report any 401/auth errors with specific troubleshooting guidance

Example output on success:
```
STEP 2: Generate CDP JWT
  ✅ JWT generated successfully
  Header: {"alg":"ES256","kid":"organizations/...","typ":"JWT"}
  Payload (iss): ...
  Payload (exp): 2026-...

STEP 3: Test facilitator connectivity
  HTTP 400 (245ms)
  ✅ Facilitator reachable and authenticated (400 = auth OK, probe body invalid — expected)
```

A `400` response from the facilitator means authentication succeeded — the probe body
is intentionally minimal and not a valid x402 request.

---

## Endpoints

### Protected (Payment Required)

**GET /api/hub-data** - 0.01 USDC
- Real-time agent hub data feed
- Active agents, trending tokens, hub status

**GET /api/agent-intel** - 0.05 USDC  
- Deep chain analysis and intelligence
- Top agents, market signals, sentiment

### Free

**GET /** - Server info and endpoint list  
**GET /health** - Health check  
**GET /debug/jwt** - JWT auth diagnostics (mainnet mode only)

---

## Testing Payments (Testnet)

1. Start the server on testnet (default)
2. Use an x402-compatible client to request a protected endpoint
3. Pay the required amount in USDC on Base Sepolia
4. x402 facilitator verifies payment on-chain
5. Server returns protected data

---

## Monitoring Revenue

### Check Wallet Balance

```bash
npx tsx scripts/check-wallet-balance.ts
```

Shows current ETH and USDC balance on Base Mainnet.

### Track x402 Revenue

```bash
# Last 24 hours
npx tsx scripts/track-x402-revenue.ts 24

# Last 5 hours
npx tsx scripts/track-x402-revenue.ts 5
```

Scans blockchain for USDC transfers to your wallet and estimates which endpoint was paid for.

---

## Production Deployment

### Option A: VPS/Cloud Server

1. **Provision Server**
   - Ubuntu 22.04+ or similar
   - At least 1GB RAM, 10GB storage
   - Open port 4020 (or your configured port)

2. **Install Node.js 22+**
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

3. **Clone & Setup**
   ```bash
   git clone <your-repo>
   cd d0xeddev-workspace
   npm install
   ```

4. **Configure .env**
   - Set `X402_PAYMENT_ADDRESS` to your wallet
   - Set `X402_NETWORK=mainnet` (or `testnet`)
   - Add `ALCHEMY_API_KEY`
   - Add `CDP_JWT_API_KEY_NAME` and `CDP_JWT_API_KEY_SECRET` for mainnet

5. **Validate CDP setup** (mainnet only)
   ```bash
   tsx scripts/test-cdp-facilitator.ts
   ```

6. **Run with PM2** (process manager)
   ```bash
   npm install -g pm2
   pm2 start "npx tsx devio-x402-server/index.js" --name x402-server
   pm2 save
   pm2 startup  # Enable auto-start on reboot
   ```

### Option B: Docker (Future)

Docker support coming soon!

---

## Security Considerations

### Environment Variables

- **NEVER commit `.env` to version control**
- Use secure environment variable management in production
- Rotate API keys regularly

### Wallet Security

- Your `X402_PAYMENT_ADDRESS` is public (receives payments)
- Keep private keys secure (not needed for x402 server operation)
- Monitor wallet balance regularly

### Rate Limiting

- Consider adding rate limiting for free endpoints
- Protected endpoints are naturally rate-limited by payment requirement

---

## Troubleshooting

### Server won't start

- Check Node.js version: `node --version` (need 22+)
- Verify dependencies: `npm install`
- Check port availability: `lsof -i :4020`

### Mainnet 401 Unauthorized

Run the diagnostic script first:
```bash
tsx scripts/test-cdp-facilitator.ts
```

Common causes and fixes:

1. **Key format issue** — Private key newlines not properly escaped in `.env`:
   - Private key must use literal `\n` (backslash-n) in `.env` files
   - Example: `CDP_JWT_API_KEY_SECRET=-----BEGIN EC PRIVATE KEY-----\nABC...XYZ\n-----END EC PRIVATE KEY-----\n`

2. **Wrong key name format** — `CDP_JWT_API_KEY_NAME` must be the full path:
   - Correct: `organizations/{org_id}/apiKeys/{key_id}`
   - Wrong: just the key ID, just the org ID, or a UUID alone

3. **Key permissions** — Check the CDP portal to ensure the key has x402 facilitator access enabled

4. **Clock skew** — JWT `nbf`/`exp` claims are checked; ensure server clock is accurate

5. **Wrong key algorithm** — CDP API keys MUST be ECDSA P-256 (ES256). Ed25519 keys will generate JWTs that are cryptographically signed locally but **rejected by the CDP facilitator** because it expects ES256. This causes silent 401 errors that look identical to credential problems. Regenerate your key in the CDP portal at [portal.cdp.coinbase.com](https://portal.cdp.coinbase.com) and select **"ECDSA"** (not "Ed25519") when creating the API key.

6. **View JWT diagnostics** at `/debug/jwt` endpoint while the server is running

### Revenue not showing

- Ensure you're checking the correct network (mainnet vs testnet)
- USDC transfers might take a few blocks to confirm
- Verify `ALCHEMY_API_KEY` is set correctly

---

## Revenue Withdrawal

To withdraw accumulated USDC:

1. Import your wallet into MetaMask or similar
2. Connect to Base Mainnet
3. Send USDC to your preferred address
4. Gas fees paid in ETH

**Note:** Keep some ETH in the wallet for gas!

---

## Next Steps

- 📊 Build revenue dashboard UI
- 🤖 Add more premium endpoints
- 💰 Integrate `$DEVIO` token for payments
- 🔐 Add API key authentication for high-volume clients

---

**Built with 🟦 by D0xedDev on Base**
