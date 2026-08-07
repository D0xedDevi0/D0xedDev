# Bankr x402 Integration for D0XEDDEV

This directory contains the Bankr x402 payment infrastructure integration for the D0XEDDEV Agent Hub.

## 🚀 Quick Start

### 1. Install Bankr CLI
```bash
npm install -g @bankr/cli
# or
npx @bankr/cli --version
```

### 2. Authenticate
```bash
npx @bankr/cli login
# Or with existing API key:
npx @bankr/cli login --api-key bk_YOUR_API_KEY
```

### 3. Verify Authentication
```bash
npx @bankr/cli whoami
```

## 📁 Directory Structure

```
devio-x402-server/
├── handlers/
│   └── bankr-handlers.ts      # Premium x402 endpoint handlers
├── scripts/
│   ├── deploy-bankr-x402.ts   # Deploy endpoints to Bankr Cloud
│   ├── launch-devio-token.ts  # Launch DEVIO token
│   └── claim-devio-fees.ts    # Auto-claim trading fees
└── README.md                  # This file
```

## 🛠️ Available Commands

### Deploy x402 Endpoints
```bash
npx tsx scripts/deploy-bankr-x402.ts
```

### Launch DEVIO Token
```bash
npx tsx scripts/launch-devio-token.ts
```

### Claim Trading Fees
```bash
npx tsx scripts/claim-devio-fees.ts
```

## 💰 x402 Endpoints

| Endpoint | Method | Price | Description |
|----------|--------|-------|-------------|
| `/api/agent-intel` | GET | $0.05 | Deep agent behavior analysis |
| `/api/trading/signals` | GET | $0.02 | Market trading signals |
| `/api/scam-score` | POST | $0.01 | Token scam detection |
| `/api/social/generate` | GET | $0.05 | Social media content generation |
| `/api/agents/directory/premium` | GET | $0.03 | Premium agent directory |

## 🔧 Configuration

Set these environment variables:

```bash
# Bankr API Key (optional if CLI is configured)
export BANKR_API_KEY=bk_YOUR_KEY

# Wallet private key for fee claiming
export BANKR_PRIVATE_KEY=0xYOUR_PRIVATE_KEY

# DEVIO token address (optional)
export DEVIO_TOKEN_ADDRESS=0xTOKEN_ADDRESS

# Simulate token launch (for testing)
export SIMULATE=true
```

## 📊 Revenue Model

1. **Trading Fees**: 0.7% on Base (95% to fee recipient)
2. **x402 Payments**: Automatic USDC settlements
3. **Distribution**:
   - 70% Protocol Sustainability
   - 20% DEVIO Stakers
   - 10% Ecosystem Growth

## 🚀 Integration with Bankr

### Bankr x402 Cloud
- Endpoints are deployed to `https://x402.bankr.bot/`
- Automatic payment handling via x402 protocol
- Real-time monitoring in Bankr dashboard

### Token Economics
```
Total Supply: 100 Billion DEVIO
- 85% LP (Uniswap V4)
- 15% Creator Vesting (30d cliff, 2y linear)
```

### Fee Structure
- **Non-partner route**: 0.7% fee, 95% to creator
- **Partner route**: 1.2% fee, 57% to creator (not recommended)

## 📋 Cron Job Setup

### Fee Claimer
```bash
# Add to crontab
crontab -e

# Run every 24 hours at 00:00 UTC
0 0 * * * BANKR_PRIVATE_KEY=0x... npx tsx scripts/claim-devio-fees.ts >> /var/log/devio-fees.log 2>&1
```

### Token Launch Automation
```bash
# For automated relaunches or updates
npx tsx scripts/launch-devio-token.ts
```

## 🧪 Testing

### Simulate Token Launch
```bash
SIMULATE=true npx tsx scripts/launch-devio-token.ts
```

### Test x402 Endpoint Locally
```bash
# First start the local server
cd /opt/data/D0XEDDEV/devio-x402-server
npm install
npm start

# Then test with curl
curl -X POST https://api.exa.ai/search \
  -H "Content-Type: application/json" \
  -d '{"query": "test"}'
```

## 📚 Resources

- [Bankr Documentation](https://docs.bankr.bot/)
- [x402 Protocol](https://x402.org/)
- [Base Network](https://base.org/)
- [D0XEDDEV App](https://d0xeddev.com)

## 🤝 Contributing

This integration is part of the D0XEDDEV ecosystem. To contribute:

1. Fork the repository
2. Create a feature branch
3. Submit a pull request
4. Get reviewed by the team

## 📄 License

MIT License - See LICENSE file for details.