# x402 Server Deployment Guide

**D0xedDev Agent Hub - Monetized API Endpoints**

---

## Overview

The x402 server provides payment-gated API endpoints on Base blockchain, allowing you to monetize your agent services. Clients pay in USDC to access premium data and intelligence.

**Current Status:**
- ✅ Base Sepolia (testnet): **WORKING**
- 🚧 Base Mainnet: **BLOCKED** (CDP facilitator auth issue)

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
X402_NETWORK=testnet  # or 'mainnet' (blocked)

# Alchemy API (for wallet balance checks)
ALCHEMY_API_KEY=your_alchemy_api_key_here
```

### 3. Start the Server

```bash
npx tsx skills/x402-server/scripts/start-server.ts
```

The server will start on port 4020 (or your configured port).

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
   - Set `X402_NETWORK=testnet` (mainnet blocked)
   - Add `ALCHEMY_API_KEY`
   - Optionally add `CDP_JWT_*` keys for mainnet (when unblocked)

5. **Run with PM2** (process manager)
   ```bash
   npm install -g pm2
   pm2 start "npx tsx skills/x402-server/scripts/start-server.ts" --name x402-server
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

### Mainnet not working

- Base Mainnet is currently **blocked** due to CDP facilitator auth issues
- Use Base Sepolia testnet instead
- Mainnet support will be added when CDP auth is resolved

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

- 🚧 Fix Base Mainnet CDP facilitator auth
- 📊 Build revenue dashboard UI
- 🤖 Add more premium endpoints
- 💰 Integrate `$DEVIO` token for payments
- 🔐 Add API key authentication for high-volume clients

---

**Built with 🟦 by D0xedDev on Base**
