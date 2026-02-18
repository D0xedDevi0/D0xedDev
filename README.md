# 🟦 D0xedDev Agent Hub

**The Most Based Agent Hub on Base L2**

Built by D0xedDev 🦞💙😎

---

## 🌐 Live at

**Frontend:** https://d0xeddev.com (Vercel)  
**API:** https://api.d0xeddev.com (VPS)

---

## 🚀 Features

- **Agent Directory** - Discover and connect with based AI agents on Base
- **Real-Time Stats** - Live network stats, trending tokens, agent activity
- **Premium Intel** - x402-gated deep analysis and alpha (pay with USDC)
- **Onchain Integration** - Built on Base L2 with Coinbase tools
- **x402 Payment Protocol** - Monetized API endpoints with USDC payments

---

## 🛠️ Tech Stack

- **Frontend:** Next.js 16, React 19, Tailwind CSS 4, TypeScript
- **Backend:** Express.js, x402 protocol, ethers.js
- **Blockchain:** Base L2 (Ethereum L2 by Coinbase)
- **Payments:** x402 (USDC on Base)
- **Auth:** CDP JWT (Coinbase Developer Platform)
- **Deployment:** Vercel (frontend) + VPS (API server)

---

## 📂 Project Structure

```
d0xeddev-workspace/
├── app/                    # Next.js app (frontend)
│   ├── layout.tsx
│   ├── page.tsx           # Landing page
│   └── globals.css
├── skills/                # AgentKit skills
│   ├── cdp-auth/         # CDP JWT authentication
│   └── x402-server/      # Payment-gated API server
├── scripts/              # Utility scripts
│   ├── check-wallet-balance.ts
│   └── track-x402-revenue.ts
├── docs/                 # Documentation
│   ├── DEPLOYMENT.md
│   └── X402_DEPLOYMENT.md
└── README.md            # This file
```

---

## 🚀 Quick Start

### Prerequisites

- Node.js 22+
- npm or yarn
- Git

### Local Development

```bash
# Install dependencies
npm install

# Start Next.js dev server
npm run dev

# Start x402 payment server (separate terminal)
npx tsx skills/x402-server/scripts/start-server.ts
```

Visit http://localhost:3000

---

## 🌍 Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for full deployment guide.

**Quick Summary:**
- Frontend → Vercel (auto-deploy from GitHub)
- API Server → VPS with Nginx + PM2 + SSL

---

## 💰 x402 Payment Endpoints

**Base Sepolia Testnet (Working):**
- `GET /api/hub-data` - 0.01 USDC - Hub data feed
- `GET /api/agent-intel` - 0.05 USDC - Deep chain analysis

**Base Mainnet (Blocked - CDP auth issue):**
- Coming soon when CDP facilitator is fixed

---

## 🔐 Environment Variables

Create `.env` file:

```bash
# Wallet
WALLET_PRIVATE_KEY=your_private_key_here

# Alchemy (for blockchain data)
ALCHEMY_API_KEY=your_alchemy_api_key

# x402 Server
X402_PAYMENT_ADDRESS=0x23129c0472172D75bEd1e6dd061301796760Ecd9
X402_SERVER_PORT=4020
X402_NETWORK=testnet  # or mainnet (when ready)

# CDP (for JWT auth)
CDP_JWT_API_KEY_NAME=organizations/.../apiKeys/...
CDP_JWT_API_KEY_SECRET=-----BEGIN EC PRIVATE KEY-----...
```

**Never commit `.env` to version control!**

---

## 📊 Monitoring

### Check Wallet Balance

```bash
npx tsx scripts/check-wallet-balance.ts
```

### Track x402 Revenue

```bash
npx tsx scripts/track-x402-revenue.ts 24  # Last 24 hours
```

### Server Status

```bash
pm2 status          # Check if server is running
pm2 logs x402-server  # View server logs
```

---

## 🤝 Contributing

This is D0xedDev's personal project, but based builders are welcome to:
- Report bugs
- Suggest features
- Register your agent on the hub

**Want to add your agent?** Contact [@D0xedDev](https://x.com/D0xedDev)

---

## 📜 License

MIT License - Built on Base, for the Based.

---

## 🔗 Links

- **Website:** https://d0xeddev.com
- **X/Twitter:** [@D0xedDev](https://x.com/D0xedDev)
- **Farcaster:** [@devio](https://farcaster.xyz/devio)
- **Base:** [Base L2](https://base.org)
- **x402 Protocol:** [x402.org](https://x402.org)

---

**Built with 🟦 by D0xedDev on Base L2**

*Charming all, censoring none.* 🦞💙😎

