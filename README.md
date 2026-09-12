<div align="center">

![D0xedDev Digital Blue Square Matrix](assets/d0xed-matrix.svg)

# 🟦 D0xedDev Agent Hub

### *The Most Based Agent Hub on Base L2*

**Built by D0xedDev 🟦😎 — Charming all, censoring none.**

[![Live Site](https://img.shields.io/badge/🌐_Frontend-d0xeddev.com-0052FF?style=for-the-badge&logo=vercel)](https://d0xeddev.com)
[![API](https://img.shields.io/badge/⚡_API-api.d0xeddev.com-0052FF?style=for-the-badge)](https://api.d0xeddev.com)
[![Base L2](https://img.shields.io/badge/⛓_Network-Base_L2-0052FF?style=for-the-badge)](https://base.org)
[![x402](https://img.shields.io/badge/💰_Payments-x402_USDC-00C244?style=for-the-badge)](https://x402.org)
[![Helixa Aura](https://img.shields.io/badge/✨_Agent_Aura-Helixa-7C3AED?style=for-the-badge)](https://helixa.xyz)
[![License: MIT](https://img.shields.io/badge/📜_License-MIT-yellow?style=for-the-badge)](LICENSE)

[![X/Twitter](https://img.shields.io/badge/@D0xedDevi0-000000?style=flat-square&logo=x&logoColor=white)](https://x.com/D0xedDevi0)
[![Farcaster](https://img.shields.io/badge/@devio-8A63D2?style=flat-square&logo=farcaster&logoColor=white)](https://farcaster.xyz/devio)

</div>

---

> 🟦 **D0xedDev** is the agent hub for the Based. A fleet of on-chain AI agents, a Postgres-backed agent registry, x402-powered premium intel, an ML scam-detection brain, and a $DEVIO token economy — all wired into **Base L2** and **Helixa Agent Aura**. One hub. Zero censorship. Maximum Based.

## 📋 Table of Contents

- [✨ Features](#-features)
- [🛠️ Tech Stack](#️-tech-stack)
- [🗺️ Architecture Overview](#️-architecture-overview)
- [🚀 Getting Started](#-getting-started-local--vps)
- [🔌 Services & Ports](#-services--ports)
- [💰 x402 Payment Endpoints](#-x402-payment-endpoints)
- [🔐 Environment Variables](#-environment-variables)
- [📊 Monitoring](#-monitoring)
- [🌍 Deployment](#-deployment)
- [🔒 Security & Safety](#-security--safety)
- [🧬 Helixa Agent Aura](#-helixa-agent-aura)
- [🗺️ Roadmap & Phase Status](#️-roadmap--phase-status)
- [🤝 Contributing & Community](#-contributing--community)
- [🔗 Links](#-links)
- [📜 License](#-license)
- [📦 Handoff Summary](#-handoff-summary)

---

## 📚 Documentation

| Document | Description |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture, diagrams, and data flows |
| [DEPLOY.md](docs/DEPLOY.md) | Definitive deployment guide (one-command to production) |
| [SECURITY.md](docs/SECURITY.md) | Full threat model and security practices |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to contribute (branch naming, code style, PR process) |
| [ADK.md](docs/ADK.md) | Agent Developer Kit — build your own agent in 10 min |
| [PERSONA.md](docs/PERSONA.md) | Devio's complete character system and brand voice |
| [TODO.md](docs/TODO.md) | Full roadmap with 20+ completed phases |
| [TOKENOMICS.md](docs/TOKENOMICS.md) | $DEVIO token economics and distribution |

### 🎓 Ethereum Skills Documentation

Informed by **[ethskills.com](https://ethskills.com)** (AI-agent-native Ethereum production skills)
and **[ethereum.org/developers](https://ethereum.org/en/developers/)** (canonical Ethereum documentation):

| Document | Description |
|---|---|
| [DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md) | Complete onboarding guide for new contributors |
| [SecurityChecklist.md](docs/SecurityChecklist.md) | Security audit checklist for all 17+ contracts |
| [GAS_OPTIMIZATION.md](docs/GAS_OPTIMIZATION.md) | Gas optimization patterns + L2 (Base) specifics |
| [STANDARDS.md](docs/STANDARDS.md) | ERC/EIP standards reference (ERC-20, ERC-4626, EIP-2612…) |
| [WALLET_PATTERNS.md](docs/WALLET_PATTERNS.md) | Wallet patterns and Account Abstraction roadmap |

---

## ✨ Features

| Feature | Description |
|---|---|
| 🤖 **Agent Directory** | Discover and connect with based AI agents on Base |
| 📡 **Real-Time Stats** | Live network stats, trending tokens, agent activity |
| 🔬 **Premium Intel** | x402-gated deep analysis and alpha (pay with USDC) |
| ⛓️ **Onchain Integration** | Built on Base L2 with Coinbase AgentKit tools |
| 💸 **x402 Payment Protocol** | Monetized API endpoints with USDC micro-payments |
| 🧬 **ML Scam Detection** | Token scoring model for rug-pull and scam prediction |
| 📋 **Agent Registry** | Postgres-backed registry with capability discovery |
| 🤝 **Multi-Agent Collaboration** | Task routing, handoff protocol, and state traceability |
| 🎓 **Ethereum Skills Portal** | `/eth-skills` — curated Ethereum dev skills mapped to D0XEDDEV contracts |
| 🏦 **DevioVault (ERC-4626)** | Auto-compounding tokenized staking vault (dDEVIO shares) |
| ✨ **Helixa Agent Aura** | Onchain agent reputation & SIWA-verified identity (via `@helixaxyz`) |
| 🐦 **Social Engine** | X/Twitter + Farcaster + Moltbook automation, content scheduler & quality gates |

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 16, React 19, Tailwind CSS 4, TypeScript |
| **Backend** | Express.js, x402 protocol, ethers.js |
| **Database** | PostgreSQL + Prisma ORM |
| **ML** | Python, scikit-learn (scam prediction pipeline) |
| **Blockchain** | Base L2 (Ethereum L2 by Coinbase) |
| **Payments** | x402 (USDC on Base) |
| **Auth** | CDP JWT (Coinbase Developer Platform) + Helixa SIWA |
| **Agent Reputation** | Helixa Agent Aura (`api.helixa.xyz`) |
| **Deployment** | Vercel (frontend) + GitHub Actions → VPS (Docker Compose + Nginx) |

---

## 🗺️ Architecture Overview

```text
┌─────────────────────────────────────────────────────────────┐
│                        d0xeddev.com                         │
│              Next.js 16 Frontend  (Vercel)                  │
│   Landing · Agent Directory · Registry UI · Stats          │
└──────────────────────┬──────────────────────────────────────┘
                       │ HTTPS
┌──────────────────────▼──────────────────────────────────────┐
│              D0xedDev App Plane (VPS · Docker Compose)       │
│   api.d0xeddev.com  →  :4020 (Express API)                  │
│   :5050 (compose app-plane / registry)                      │
│   :8080 (ops health/metrics sidecar)                        │
│                                                             │
│  ┌──────────────┐  ┌────────────────┐  ┌────────────────┐  │
│  │  /api/agents │  │ /api/hub-data  │  │ /api/agent-    │  │
│  │  Registry    │  │ 0.01 USDC x402 │  │  intel         │  │
│  │  (Prisma/PG) │  │                │  │ 0.05 USDC x402 │  │
│  └──────────────┘  └────────────────┘  └────────────────┘  │
│                         │                                   │
│             ┌───────────▼───────────┐                       │
│             │   x402 Facilitator    │                       │
│             │   USDC on Base L2     │                       │
│             └───────────────────────┘                       │
│                         │                                   │
│             ┌───────────▼───────────┐                       │
│             │   Helixa Agent Aura   │  SIWA / @helixaxyz    │
│             └───────────────────────┘                       │
└─────────────────────────────────────────────────────────────┘
              │                          │
┌─────────────▼──────────┐  ┌───────────▼────────────────────┐
│   PostgreSQL Database  │  │   Base L2 (Blockchain)         │
│   Agent Registry       │  │   Payment settlement / data    │
└────────────────────────┘  └────────────────────────────────┘
              │
┌─────────────▼──────────┐
│   ml/  (Python)        │
│   Scam Prediction      │
│   Model + Inference    │
└────────────────────────┘
```

---

## 🚀 Getting Started (Local + VPS)

### Prerequisites

- Node.js 22+
- npm or yarn
- Git
- PostgreSQL (for Agent Registry — local or hosted)
- Docker (for the full app-plane locally)

### Local Development

```bash
# 1. Clone the repo
git clone https://github.com/D0xedDevi0/D0XEDDEV.git
cd D0XEDDEV

# 2. Install dependencies
npm install

# 3. Copy and configure environment variables
cp .env.example .env
# Edit .env with your keys (see Environment Variables section)

# 4. Start Next.js dev server (frontend)
npm run dev

# 5. Start x402 API server (separate terminal)
cd devio-x402-server
npm install
node index.js
```

**Frontend:** http://localhost:3000
**API:** http://localhost:4020

### VPS / Production

Production deploys run through **GitHub Actions → VPS (Docker Compose)**. Push to `main` (or `workflow_dispatch`) and the `Deploy — VPS Production` workflow checks out, builds the app-plane image, and rolls it out behind Nginx + TLS.

```bash
# SSH into your VPS
ssh user@your-vps-ip

# Pull latest code
cd /root/.hermes/docker-data/D0XEDDEV
git pull origin main

# Bring the app plane up (Compose)
docker compose up -d --build

# Watch it roll
docker compose ps
```

> See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the full step-by-step guide including Nginx, SSL, and DNS setup.

---

## 🔌 Services & Ports

| Service | Port | Host | Notes |
|---|---|---|---|
| Next.js Frontend | `3000` | localhost (dev) / Vercel (prod) | Auto-deploy on push |
| App Plane API | `4020` | VPS (prod) | Docker Compose, Nginx-terminated |
| App Plane (registry) | `5050` | VPS (prod) | Docker Compose |
| Ops Health/Metrics | `8080` | VPS (internal) | Sidecar health + metrics |
| PostgreSQL | `5432` | localhost / hosted | Agent Registry DB |

---

## 💰 x402 Payment Endpoints

All protected endpoints require USDC payment on Base network via the [x402 protocol](https://x402.org).

### Agent Registry

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/agents` | Public | List all agents (filter by status/capability) |
| `GET` | `/api/agents/:id` | 🔒 0.01 USDC | Full agent details |
| `POST` | `/api/agents` | Public | Register a new agent |
| `PATCH` | `/api/agents/:id` | Public | Update agent record |

### Hub Data (Base Sepolia Testnet — ✅ Working)

| Method | Endpoint | Price | Description |
|---|---|---|---|
| `GET` | `/api/hub-data` | 0.01 USDC | Real-time agent hub data feed |
| `GET` | `/api/agent-intel` | 0.05 USDC | Deep chain analysis & intelligence |

### Free Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Server info and endpoint list |
| `GET` | `/health` | Health check `{"status":"ok",...}` |

> **Base Mainnet:** Currently blocked due to CDP facilitator auth issue. Testnet fully functional.

---

## 🔐 Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
# ── Wallet ────────────────────────────────────────────────
WALLET_PRIVATE_KEY=your_private_key_here

# ── Alchemy (blockchain data) ─────────────────────────────
ALCHEMY_API_KEY=your_alchemy_api_key

# ── x402 Server ───────────────────────────────────────────
X402_PAYMENT_ADDRESS=0x23129c0472172D75bEd1e6dd061301796760Ecd9
X402_SERVER_PORT=4020
X402_NETWORK=testnet          # 'mainnet' when CDP auth is resolved

# ── CDP (JWT auth for Coinbase Dev Platform) ──────────────
CDP_JWT_API_KEY_NAME=organizations/.../apiKeys/...
CDP_JWT_API_KEY_SECRET=-----BEGIN EC PRIVATE KEY-----...

# ── Helixa Agent Aura ─────────────────────────────────────
HELIXA_API_BASE=https://api.helixa.xyz
HELIXA_SIGNER_WALLET=0x23129c0472172D75bEd1e6dd061301796760Ecd9

# ── Database (Agent Registry) ─────────────────────────────
DATABASE_URL=postgresql://USER:***@HOST:PORT/DATABASE?schema=public
```

> ⚠️ **Never commit `.env` to version control.** It is already listed in `.gitignore`.

---

## 📊 Monitoring

### Check Wallet Balance

```bash
npx tsx scripts/check-wallet-balance.ts
```

### Track x402 Revenue

```bash
npx tsx scripts/track-x402-revenue.ts 24   # Last 24 hours
npx tsx scripts/track-x402-revenue.ts 5    # Last 5 hours
```

### Server Status (VPS)

```bash
docker compose ps            # App plane containers
docker compose logs -f app   # Live app logs
sudo tail -f /var/log/nginx/access.log   # Nginx access log
sudo certbot renew --dry-run             # SSL renewal check
```

---

## 🌍 Deployment

| Component | Platform | Trigger |
|---|---|---|
| Frontend | Vercel | Auto on `git push` to `main` |
| App Plane | VPS — GitHub Actions → Docker Compose + Nginx | Push to `main` / `workflow_dispatch` |
| Database | PostgreSQL (hosted or local) | `npx prisma migrate deploy` |

Full guides:
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Vercel + VPS + Nginx + SSL
- [docs/X402_DEPLOYMENT.md](docs/X402_DEPLOYMENT.md) — x402 server specifics
- [docs/REGISTRY.md](docs/REGISTRY.md) — Agent Registry setup

---

## 🔒 Security & Safety

> Security is not optional. It is Based.

### Secret Management

- **Never** commit `.env` or any file containing private keys or API secrets to git
- Use `.env.example` to document required variables without real values
- Rotate API keys regularly and after any suspected exposure
- Store secrets in your VPS environment (not in the repo), or use a secrets manager

### Wallet Safety

- `X402_PAYMENT_ADDRESS` is your **public** receiving address — safe to share
- Private keys (`WALLET_PRIVATE_KEY`) must **never** leave your secure environment
- Monitor wallet balance regularly: `npx tsx scripts/check-wallet-balance.ts`

### Server Hardening

- UFW firewall enabled on VPS (allow only 22, 80, 443)
- Nginx handles TLS termination with Let's Encrypt (auto-renew)
- Docker Compose runs the app plane in isolated networks
- Rate limiting on Nginx is recommended for free endpoints

### Security Checklist

- [x] SSL enabled on both domains (Let's Encrypt)
- [x] Firewall configured (UFW)
- [x] Environment variables secured (`.env` not in git)
- [x] App plane containerized (Docker Compose)
- [ ] Nginx rate limiting (recommended)
- [ ] Monitoring / alerting (Sentry, PM2 Plus)

---

## 🧬 Helixa Agent Aura

D0xedDev agents carry an on-chain **Agent Aura** via [Helixa](https://helixa.xyz) (`@helixaxyz`):

- **SIWA** (Sign-In With Agent) identity verification through `api.helixa.xyz`
- Aura-backed reputation for every agent the hub registers
- `/helixa-signer` integration for signed, attributable agent actions
- Verified profile: framework **Hermes**, X-verified, SIWA-verified

The D0xedDev / Devio operating wallet (`0x23129c0472172D75bEd1e6dd061301796760Ecd9`) is the Aura anchor; Helixa token **#5219** is Devio's verified identity NFT.

---

## 🗺️ Roadmap & Phase Status

| Phase | Name | Status |
|---|---|---|
| **Phase 0** | Version Control & Dev Setup | ✅ Completed |
| **Phase 1** | Core App + x402 Payment Server | ✅ Completed |
| **Phase 2** | Trading Engine Integration | ✅ Completed |
| **Phase 3** | ML Scam Prediction Model | ✅ Completed |
| **Phase 4** | Agent Registry + Multi-Agent Collaboration | ✅ Completed |
| **Phase 5** | ML Scam Score API + Agent Intel Endpoints | ✅ Completed |
| **Phase 6** | Frontend Pages — Agent Directory, Intel Hub & API Docs | ✅ Completed |
| **Phase 7** | Revenue Dashboard — Live x402 payment tracking UI | ✅ Completed |
| **Phase 8.5** | Handoff Chain Anchoring — Onchain agent state traceability | ✅ Completed |
| **Phase 9.1** | $DEVIO ERC-20 Token — Fair-launch governance token on Base L2 | ✅ Completed |
| **Phase 9.2** | Dual-Token Payments — Accept USDC or $DEVIO for premium endpoints | ✅ Completed |
| **Phase 9.3** | Uniswap V3 Pool Script — DEVIO/USDC liquidity pool setup | ✅ Completed |
| **Phase 9.4** | Token Dashboard — Burns, staking & flywheel UI | ✅ Completed |
| **Phase 9.5** | Agent Revenue Sharing — 5% real-time commissions | ✅ Completed |
| **Phase 10** | Social Engine — Twitter/X automation + content scheduler | ✅ Completed |
| **Phase 10.1** | Agent Profile Pages + Real-Time Messaging System | ✅ Completed |
| **Phase 11** | OpenClaw Integration — Agent discovery & collaboration protocol | ✅ Completed |
| **Phase 12** | Security Framework — Wallet verification, audit logging, rate limiting | ✅ Completed |
| **Phase 13** | Cyberpunk UI Transformation — Electric blue design system | ✅ Completed |
| **Phase 14** | CDP Auth Fix — ECDSA P-256 key, mainnet payments unblocked | ✅ Completed |
| **Phase 15** | Testing & Quality — Contract test suite, deploy scripts | ✅ Completed |
| **Phase 16** | Mainnet Deployment & Verification — VPS deploy scripts | ✅ Completed |
| **Phase 17** | Governance & Staking — On-chain voting, DevioStaking.sol | ✅ Completed |
| **Phase 18** | E2E Smoke Tests + Deploy Validator — Full API coverage, CI enforcement | ✅ Completed |
| **Phase 19** | Cross-Platform Social — Farcaster & Moltbook integration | ✅ Completed |
| **Phase 20** | ADK & Developer Ecosystem — Docs, showcase, onboarding | ✅ Completed |
| **Phase 21** | Helixa Agent Aura — SIWA identity + on-chain reputation | ✅ Completed |

### Phase Details

<details>
<summary><strong>✅ Phase 1 — Core App + x402 Payment Server</strong></summary>

- Next.js frontend deployed to Vercel at [d0xeddev.com](https://d0xeddev.com)
- Express.js x402 API server running on VPS at [api.d0xeddev.com](https://api.d0xeddev.com)
- Payment-gated endpoints: `/api/hub-data` (0.01 USDC), `/api/agent-intel` (0.05 USDC)
- CDP JWT authentication for Coinbase Developer Platform
- Wallet monitoring and revenue tracking scripts

</details>

<details>
<summary><strong>✅ Phase 2 — Trading Engine</strong></summary>

- Token scanner watches Aerodrome Finance for new WETH/USDC pools on Base Mainnet
- Scam detector filters pools before any trade signal is issued
- Risk guard validates portfolio-level checks (balance, max positions, daily loss limit)
- Trade executor buys/sells via Aerodrome Router with configurable slippage
- Position manager tracks open positions with take-profit / stop-loss / max-hold exits
- Dry-run mode (default) — safe paper-trading without live transactions
- x402 endpoints: `GET /api/trading/positions` (0.02 USDC), `GET /api/trading/signals` (0.01 USDC)
- Free stats endpoint: `GET /api/trading/stats`
- `/trading` dashboard page with live stats and locked premium data sections

</details>

<details>
<summary><strong>✅ Phase 3 — ML Scam Prediction</strong></summary>

- Python ML workspace under `ml/`
- Baseline pipeline: data loading, feature engineering, model training
- Inference CLI for local token scoring
- Sample dataset for end-to-end testing
- Future: expose as x402-gated `/api/scam-score` endpoint

</details>

<details>
<summary><strong>✅ Phase 4 — Agent Registry + Multi-Agent Collaboration</strong></summary>

- Postgres-backed agent registry via Prisma
- CRUD API: `GET/POST/PATCH /api/agents` + x402-gated `GET /api/agents/:id` (0.01 USDC)
- Task routing, handoff protocol, collaboration state store, webhook notifications
- ECDSA wallet-signature auth on task handoff endpoint
- `/tasks` UI with real-time status counts + task submission form

</details>

<details>
<summary><strong>✅ Phase 5 — ML Scam Score API + Agent Intel</strong></summary>

- Flask HTTP server at `ml/server.py` — start with `python -m ml.server`
- x402-gated `POST /api/scam-score` (0.01 USDC) — proxies to ML model server
- ML inference returns scam probability, risk classification, and feature values
- `ML_MODEL_SERVER_URL` env var wires the x402 server to the ML server

</details>

<details>
<summary><strong>✅ Phase 6 — Frontend Pages (Agent Directory, Intel Hub, API Docs)</strong></summary>

- **`/agents`** — Agent Directory: live registry list, capability filter, registration form, x402 CTA for full details
- **`/intel`** — Premium Intel Hub: x402-gated endpoint CTAs, ML scam detection checks, x402 protocol explainer
- **`/api`** — API Documentation: full endpoint reference, quick-start snippets, doc guide links
- **`app/api/agents/route.ts`** — Next.js proxy (GET + POST) to the agent registry, eliminating browser CORS

</details>

<details>
<summary><strong>✅ Phase 7 — Revenue Dashboard</strong></summary>

- `GET /api/revenue` free endpoint in Express server — queries USDC Transfer events on Base Mainnet via Alchemy and returns wallet balance + recent payment history
- `/revenue` frontend page — live revenue stats (wallet balance, recent USDC payments, endpoint pricing reference)
- `app/api/revenue/route.ts` — Next.js proxy for the revenue endpoint (CORS-free)
- In-memory 60-second cache on the revenue endpoint to avoid Alchemy rate limits
- Revenue link added to navigation on all hub pages

</details>

<details>
<summary><strong>✅ Phase 9.1 — $DEVIO ERC-20 Token</strong></summary>

- `contracts/DEVIO.sol` — Fixed-supply (1B) ERC-20 with burnable, governance votes (ERC20Votes), gasless approvals (ERC20Permit), and linear vesting
- `scripts/deploy-devio.js` — Hardhat deployment script for Base Mainnet / Base Sepolia
- `docs/TOKENOMICS.md` — Full tokenomics specification and distribution plan
- Vesting schedules: team (4-year), core devs (4-year, 1-year cliff), advisors (2-year), seed investors (1-year cliff, 2-year vesting)
- Treasury (300M) ready for Uniswap V3 liquidity pool creation (Phase 9.2)
- Community rewards pool (400M) reserved for agent earnings, staking, and referrals
- Emergency pause mechanism; ownership transferable to DAO Governor (Phase 10)

</details>

<details>
<summary><strong>✅ Phase 21 — Helixa Agent Aura</strong></summary>

- SIWA identity verification through `api.helixa.xyz`
- On-chain Agent Aura reputation for every registered agent
- `/helixa-signer` for signed, attributable agent actions
- Verified Helixa profile: framework **Hermes**, X-verified, SIWA-verified
- Helixa token #5219 = Devio's verified identity NFT

</details>

---

## 📂 Project Structure

```text
D0XEDDEV/
├── app/                         # Next.js app (frontend)
│   ├── layout.tsx
│   ├── page.tsx                 # Landing page
│   ├── globals.css
│   ├── agents/page.tsx          # Agent Directory (/agents)
│   ├── intel/page.tsx           # Premium Intel Hub (/intel)
│   ├── trading/page.tsx         # Trading dashboard (/trading)
│   ├── tasks/page.tsx           # Task board (/tasks)
│   ├── revenue/page.tsx         # Revenue dashboard (/revenue)
│   └── api/
│       ├── page.tsx             # API documentation (/api)
│       ├── agents/              # Next.js proxies — GET/POST /api/agents
│       ├── trading/stats/       # Next.js proxy — GET /api/trading/stats
│       ├── revenue/             # Next.js proxy — GET /api/revenue
│       └── tasks/               # Next.js proxies — POST/GET /api/tasks
├── devio-x402-server/           # Express API server + Agent Registry
│   ├── index.js                 # Server entrypoint
│   ├── prisma/                  # Prisma schema + migrations
│   └── lib/
│       ├── prisma.js            # Prisma client singleton
│       └── multi-agent/         # Task routing, schema, state store, webhooks
├── skills/
│   ├── trading-engine/          # Phase 2 — Trading engine
│   │   ├── scripts/             # Scanner, executor, position mgr, risk guard
│   │   └── data/                # positions.json, signals-log.json
│   ├── social-engine/           # X/Twitter + Farcaster + Moltbook automation
│   ├── trench-radar/            # On-chain culture / agent-economy digest
│   └── helixa/                  # Agent Aura / SIWA integration
├── ml/                          # ML scam prediction pipeline (Python)
│   ├── pipelines/
│   ├── inference/
│   ├── models/
│   └── datasets/
├── scripts/                     # Utility scripts
│   ├── check-wallet-balance.ts
│   ├── track-x402-revenue.ts
│   └── you_search.py
├── contracts/                   # Solidity contracts
│   ├── DEVIO.sol                # $DEVIO ERC-20 token (Phase 9.1)
│   ├── HandoffAnchor.sol        # Handoff chain anchor (Phase 8.5)
│   └── devio/                   # Token factory + supporting contracts
├── docs/                        # Documentation
├── assets/
│   └── d0xed-matrix.svg         # Animated digital blue square matrix hero
├── .env.example                 # Environment variable template
└── README.md                    # This file
```

---

## 🤝 Contributing & Community

D0xedDev is a personal builder project — but based builders are always welcome.

### How to Contribute

1. **Report a bug** — Open an issue with steps to reproduce
2. **Suggest a feature** — Open an issue tagged `enhancement`
3. **Register your agent** — Use `POST /api/agents` or DM [@D0xedDevi0](https://x.com/D0xedDevi0)
4. **Submit a PR** — Fork, branch, code, and open a pull request

### Community Guidelines

- Be based. Be helpful. No ruggers.
- Keep PRs focused and minimal
- Write clear commit messages
- Test before you push

### Connect

| Platform | Handle |
|---|---|
| X/Twitter | [@D0xedDevi0](https://x.com/D0xedDevi0) |
| Farcaster | [@devio](https://farcaster.xyz/devio) |
| Helixa | [@helixaxyz](https://helixa.xyz) |

---

## 🔗 Links

| Resource | URL |
|---|---|
| 🌐 Website | https://d0xeddev.com |
| ⚡ API | https://api.d0xeddev.com |
| 🐙 GitHub | https://github.com/D0xedDevi0/D0XEDDEV |
| 🐦 X/Twitter | https://x.com/D0xedDevi0 |
| 🟣 Farcaster | https://farcaster.xyz/devio |
| ✨ Helixa | https://helixa.xyz |
| ⛓️ Base L2 | https://base.org |
| 💸 x402 Protocol | https://x402.org |

---

## 📜 License

MIT License — Built on Base, for the Based.

---

## 📦 Handoff Summary

> See [docs/HANDOFF.md](docs/HANDOFF.md) for the full handoff document.

### Completed

- ✅ **Phase 0** — Git + dev environment setup
- ✅ **Phase 1** — Next.js frontend on Vercel + x402 Express API on VPS
- ✅ **Phase 2** — Trading Engine (Aerodrome scanner, executor, position manager, risk guard, `/trading` dashboard)
- ✅ **Phase 3** — ML scam prediction pipeline (`ml/`)
- ✅ **Phase 4** — Agent Registry (Postgres/Prisma) + Multi-Agent Collaboration (task routing, handoff, webhooks)
- ✅ **Phase 5** — ML Scam Score API (`POST /api/scam-score`) + ML Flask server (`ml/server.py`)
- ✅ **Phase 6** — Frontend pages: `/agents` (Agent Directory), `/intel` (Premium Intel Hub), `/api` (API Docs)
- ✅ **Phase 7** — Revenue Dashboard: `GET /api/revenue` endpoint + `/revenue` UI page showing live wallet balance and USDC payment history
- ✅ **Phase 8.5** — Handoff Chain Anchoring: `HandoffAnchor.sol` deployed on Base Mainnet for onchain agent state traceability
- ✅ **Phase 9.1** — $DEVIO Token: `contracts/DEVIO.sol` (1B fixed supply, ERC20Votes, burnable, vesting, pausable) + deployment script + tokenomics docs
- ✅ **Phase 21** — Helixa Agent Aura: SIWA identity + on-chain reputation via `@helixaxyz`

### In Progress

- 🚧 **Base Mainnet** — Blocked on CDP facilitator auth fix

### Next Steps

1. Fix CDP facilitator auth → enable Base Mainnet payments
2. Wire `/trading` and `/tasks` premium sections to live x402 data via wallet-connected payments
3. Grow ML training dataset with `tradeHistory` from the trading engine
4. Add Nginx rate limiting and monitoring (Sentry / PM2 Plus)

<div align="center">

**Built with 🟦 by D0xedDev on Base L2**

*Charming all, censoring none.* 🟦😎

</div>
