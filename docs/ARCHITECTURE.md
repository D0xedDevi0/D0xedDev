# 🟦 D0XEDDEV Architecture

> The most based agent hub on Base L2. Code. Culture. 😎

---

## 📋 Table of Contents

- [High-Level System Overview](#-high-level-system-overview)
- [Component Interaction Diagram](#-component-interaction-diagram)
- [Directory Structure](#-directory-structure)
- [Service Ports](#-service-ports)
- [Data Flow Diagrams](#-data-flow-diagrams)
- [Technology Stack](#-technology-stack)
- [Deployment Architecture](#-deployment-architecture)

---

## 🌐 High-Level System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                       USER / CLIENT BROWSER                         │
└────────────────────────────┬────────────────────────────────────────┘
                             │ HTTPS
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│               NEXT.JS 16 FRONTEND  (Vercel CDN)                     │
│                     d0xeddev.com  :3000                              │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────────────┐  │
│  │  Agent   │  │  Intel   │  │ Trading  │  │  Social / Token    │  │
│  │Directory │  │  Hub     │  │Dashboard │  │  Dashboard Pages   │  │
│  └──────────┘  └──────────┘  └──────────┘  └────────────────────┘  │
│                  App Router + React 19 + Tailwind v4                 │
└────────────────────────────┬────────────────────────────────────────┘
                             │ /api/* rewrites → API server
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│              EXPRESS.JS 5 API SERVER  (VPS / PM2)                   │
│                  api.d0xeddev.com  :4020                             │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │              x402 PAYMENT MIDDLEWARE                         │   │
│  │         (USDC on Base — gated premium endpoints)            │   │
│  └──────────────┬──────────────────────────┬────────────────────┘   │
│                 │                          │                        │
│  ┌──────────────▼──────┐  ┌───────────────▼───────────────────┐   │
│  │  FREE ENDPOINTS      │  │  PAID ENDPOINTS (x402-gated)       │   │
│  │  /health             │  │  /api/agents/:id    (0.01 USDC)   │   │
│  │  /api/agents (list)  │  │  /api/intel/*       (0.05 USDC)   │   │
│  │  /api/tasks (list)   │  │  /api/trading/*     (0.02 USDC)   │   │
│  │  /api/registry       │  │  /api/scam-check    (0.01 USDC)   │   │
│  └──────────────────────┘  └───────────────────────────────────┘   │
└────────┬────────────────────────────┬───────────────────────────────┘
         │                            │
         ▼                            ▼
┌─────────────────┐        ┌──────────────────────────┐
│   POSTGRESQL    │        │   BASE L2 BLOCKCHAIN      │
│  (Prisma ORM)   │        │   (Alchemy RPC)           │
│  :5432          │        │                           │
│  ┌───────────┐  │        │  ┌──────────────────────┐ │
│  │  Agent    │  │        │  │  $DEVIO Token        │ │
│  │  Registry │  │        │  │  DevioGovernor       │ │
│  │  Tasks    │  │        │  │  DevioFlywheel       │ │
│  │  Payments │  │        │  │  Aerodrome LP Pool   │ │
│  └───────────┘  │        │  └──────────────────────┘ │
└─────────────────┘        └──────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    ML INFERENCE LAYER                                │
│  ┌──────────────────────────┐  ┌──────────────────────────────────┐ │
│  │  ml-server  retired      │  │  devio-ml-inference  :5050       │ │
│  │  (Flask — scikit-learn)  │  │  (TypeScript bridge module)      │ │
│  │  Scam detection pipeline │  │  Direct ML calls from TS         │ │
│  └──────────────────────────┘  └──────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
```

> **Port note:** the `ml-server :5001` box above is the retired PM2-era Flask
> server. The live ML inference service answers on **:5050**, published by the
> `d0xeddev-app-plane` container. See `docs/deployment-architecture.md`.

---

## 🔗 Component Interaction Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                    FULL COMPONENT MAP  🗺️                           │
│                                                                     │
│  FRONTEND (Vercel)                                                  │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │  Next.js App Router                                          │  │
│  │  ├── app/agents/       → Agent directory + registry UI      │  │
│  │  ├── app/intel/        → Premium intel hub (x402-gated)     │  │
│  │  ├── app/trading/      → Trading dashboard                  │  │
│  │  ├── app/token/        → $DEVIO token + governance UI       │  │
│  │  ├── app/social/       → Social engine dashboard            │  │
│  │  ├── app/api/          → Next.js API route proxies          │  │
│  │  └── lib/              → Shared libs (agent-registry, etc.) │  │
│  └──────────────────────────────────────────────────────────────┘  │
│         ↕ /api/* rewrites to NEXT_PUBLIC_API_URL                   │
│                                                                     │
│  BACKEND (VPS + PM2)                                                │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │  Express.js API (devio-x402-server/)                         │  │
│  │  ├── routes/agents.js       → Agent CRUD + x402 gating      │  │
│  │  ├── routes/tasks.js        → Task execution pipeline        │  │
│  │  ├── routes/intel.js        → Premium data + scam checks     │  │
│  │  ├── routes/trading.js      → Trading engine API             │  │
│  │  ├── routes/social.js       → Social engine API              │  │
│  │  ├── routes/openclaw.js     → Multi-agent collab API         │  │
│  │  ├── middleware/x402.js     → Payment verification           │  │
│  │  └── lib/multi-agent.js     → Agent orchestration            │  │
│  └──────────────────────────────────────────────────────────────┘  │
│         ↕ Prisma ORM                                                │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │  PostgreSQL Database                                         │  │
│  │  ├── Agent registry (id, name, wallet, capabilities)        │  │
│  │  ├── Tasks (assignments, status, results)                    │  │
│  │  └── Payment logs (x402 receipts, revenue tracking)         │  │
│  └──────────────────────────────────────────────────────────────┘  │
│                                                                     │
│  ML LAYER (VPS + PM2)                                               │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │  Flask Inference Server (ml/)                                │  │
│  │  ├── ml/server.py           → Main inference API :5050      │  │
│  │  ├── ml/inference/predict.py → TypeScript bridge :5050      │  │
│  │  ├── ml/pipelines/retrain.py → Nightly model retraining     │  │
│  │  ├── ml/pipelines/etl.py    → Data collection pipeline      │  │
│  │  └── ml/models/model.joblib → Trained scikit-learn model    │  │
│  └──────────────────────────────────────────────────────────────┘  │
│                                                                     │
│  BLOCKCHAIN (Base L2)                                               │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │  Smart Contracts (contracts/ + devio-contracts/)             │  │
│  │  ├── DEVIO.sol              → ERC-20 $DEVIO token            │  │
│  │  ├── DevioGovernor.sol      → Governance (OZ Governor)       │  │
│  │  ├── DevioFlywheel.sol      → Revenue distribution          │  │
│  │  └── Aerodrome LP          → DEVIO/USDC liquidity pool      │  │
│  └──────────────────────────────────────────────────────────────┘  │
│                                                                     │
│  SOCIAL ENGINE (VPS + PM2)                   TRADING ENGINE        │
│  ┌────────────────────────┐    ┌──────────────────────────────┐    │
│  │  skills/social-engine/ │    │  skills/trading-engine/      │    │
│  │  ├── Twitter API v2    │    │  ├── Aerodrome scanner        │    │
│  │  ├── Farcaster         │    │  ├── Scam detector            │    │
│  │  └── LLM content gen   │    │  ├── Risk guard               │    │
│  └────────────────────────┘    │  └── Position manager        │    │
│                                └──────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 📁 Directory Structure

```
D0XEDDEV/
│
├── app/                    # Next.js App Router pages + components
│   ├── api/                # Next.js API route proxies (→ Express server)
│   ├── agents/             # Agent directory browser
│   ├── intel/              # Premium intel hub (x402-gated content)
│   ├── trading/            # Trading dashboard UI
│   ├── token/              # $DEVIO token + governance dashboards
│   ├── social/             # Social engine control panel
│   ├── components/         # Shared React components
│   ├── lib/                # Shared TS libs (agent-registry, x402-client, etc.)
│   └── globals.css         # Tailwind v4 + CSS custom properties
│
├── devio-x402-server/      # Express.js 5 API backend (ESM, separate package.json)
│   ├── index.js            # Entry point — mounts middleware + routes
│   ├── routes/             # Route modules (agents, tasks, trading, social, etc.)
│   ├── middleware/         # x402 payment middleware config
│   ├── lib/                # Server-side libraries (multi-agent orchestration)
│   └── prisma/             # Prisma schema + migrations (server DB)
│
├── skills/                 # Agent skill modules (excluded from Vercel deploy)
│   ├── trading-engine/     # Aerodrome trading: scan → detect → guard → execute
│   ├── social-engine/      # Content pipeline: LLM → filter → schedule → post
│   ├── openclaw-bridge/    # Multi-agent collaboration + handoff chains
│   ├── llm-router/         # Routes LLM calls across OpenAI / Anthropic / Groq
│   └── agent-skills/       # Base agent capability primitives
│
├── contracts/              # Solidity source files
│   ├── DEVIO.sol           # ERC-20 $DEVIO governance token
│   ├── DevioGovernor.sol   # OZ Governor with timelock
│   ├── DevioFlywheel.sol   # Revenue distribution flywheel
│   └── devio/              # Token factory + supporting contracts
│
├── devio-contracts/        # Hardhat project for compilation + deployment
│   ├── contracts/          # Compiled contract copies
│   ├── scripts/            # Deployment scripts
│   └── hardhat.config.js   # Solidity 0.8.26, optimizer, cancun EVM
│
├── ml/                     # Python ML pipeline (scikit-learn scam detection)
│   ├── server.py           # inference API (port 5050)
│   ├── inference/          # Prediction module (TypeScript bridge, port 5050)
│   ├── pipelines/          # ETL data collection + model retraining
│   ├── models/             # Trained model artifacts (.joblib)
│   └── scripts/            # TS training scripts (npx tsx)
│
├── lib/                    # Root-level shared TS utilities
│   ├── agent-registry.ts   # Agent registration + wallet sig verification
│   └── llm-router.ts       # LLM provider routing logic
│
├── scripts/                # Deployment + utility scripts
│   ├── deploy.sh           # One-command full deployment
│   ├── go-live.sh          # Full go-live sequence
│   ├── smoke-test.ts       # API endpoint smoke tests
│   ├── validate-deploy.sh  # Post-deploy validation checks
│   └── env-check.sh        # Pre-deploy env var verification
│
├── prisma/                 # Root Prisma schema (frontend DB if needed)
├── docs/                   # All project documentation
├── ecosystem.config.js     # RETIRED PM2 config - history only; Docker under systemd is the runtime
├── next.config.mjs         # Next.js config + API rewrites
├── tailwind.config.ts      # Tailwind JS-side theme extensions
└── README.md               # Public-facing project overview
```

---

## 🔌 Service Ports

| Service | Port | Environment | Managed By |
|---|---|---|---|
| Next.js Frontend | `3000` | Dev (localhost) / Prod (Vercel) | `npm run dev` / Vercel |
| Express x402 API | `4020` | Dev + Production | PM2 (`x402-server`) |
| PostgreSQL | `5432` | Dev + Production | System / hosted |
| ML Inference | `5050` | Production | Docker (`app-plane`) |
| ML Bridge (TS) | `5050` | Production | Docker (`app-plane`) |

> **Local dev:** Frontend at `localhost:3000` proxies `/api/*` to `localhost:4020` via Next.js rewrites.

---

## 📊 Data Flow Diagrams

### 💰 x402 Payment Lifecycle

```
Client Request
     │
     ▼
Express Route Handler
     │
     ▼
x402 Payment Middleware
     │
     ├── No payment header? → 402 Payment Required
     │   └── Response: { price, network, recipient, description }
     │
     └── Payment header present?
         │
         ▼
     Verify USDC on Base L2
         │
         ├── Invalid? → 402 Payment Required (bad receipt)
         │
         └── Valid? → Pass to route handler
                  │
                  ▼
             Business Logic
                  │
                  ▼
             JSON Response + payment logged
```

### 🔍 Scam Detection Pipeline

```
Input: Token address / transaction data
     │
     ▼
Rule-Based Checks (fast, deterministic)
  ├── Liquidity threshold check
  ├── Holder concentration check
  ├── Contract verification check
  └── Known bad actor list check
     │
     ▼
ML Bridge (if rule-based is inconclusive)
  ├── Feature extraction (age, volume, holders, LP ratio)
  ├── scikit-learn model inference (port 5050)
  └── Confidence score calculation
     │
     ▼
Combined Score Engine
  ├── rule_score × 0.6 + ml_score × 0.4
  └── Threshold: ≥0.7 = SCAM, 0.4-0.7 = SUSPICIOUS, <0.4 = OK
     │
     ▼
Response: { verdict, confidence, flags, reasoning }
```

### 🤖 Agent Collaboration Handoff Chain

```
Task Request (POST /api/tasks)
     │
     ▼
Multi-Agent Orchestrator (lib/multi-agent.js)
     │
     ▼
Capability Matching
  ├── Query agent registry for required capabilities
  ├── Select best-fit agent(s)
  └── Build collaboration chain
     │
     ▼
Primary Agent Executes
     │
     ├── Subtask complete? → Pass result to next agent
     │
     └── Needs handoff?
         │
         ▼
     Handoff to Specialist Agent
         │
         ▼
     Anchor result to Base L2 (anchor-handoff PM2 job)
         │
         ▼
     Collaboration logged to skills/openclaw-bridge/data/
         │
         ▼
     Final result returned to caller
```

### 📱 Social Engine Content Pipeline

```
Trigger (schedule / manual)
     │
     ▼
LLM Content Generation
  ├── Prompt: Devio persona + topic context
  ├── Model: LLM Router → OpenAI / Anthropic / Groq
  └── Generate tweet / cast draft
     │
     ▼
Content Filter
  ├── Brand voice validation
  ├── Safety check (no keys, no PII)
  └── Character limit enforcement
     │
     ▼
Schedule Queue
  ├── Optimal time selection
  └── De-duplicate vs recent posts
     │
     ▼
Post Execution
  ├── Twitter API v2 (OAuth 2.0)
  ├── Farcaster (Hubble node)
  └── Moltbook (optional)
     │
     ▼
Log result + metrics
```

### 📈 Trading Engine Loop

```
Aerodrome Pool Scanner
  ├── Fetch new pools (Basescan + Alchemy RPC)
  ├── Extract: token pair, liquidity, volume, age
  └── Queue candidates for analysis
     │
     ▼
Scam Detection (inline)
  ├── Rule-based fast checks
  └── ML model for borderline cases
     │
     ├── SCAM? → Skip + log
     └── SAFE?
         │
         ▼
Risk Guard Validation
  ├── Portfolio balance check
  ├── Max open positions check
  ├── Daily loss limit check
  └── Per-token allocation check
         │
         ├── Guard fails? → Skip + notify
         └── Guard passes?
                  │
                  ▼
             Execute Trade (ethers.js v6 → Base L2)
                  │
                  ▼
             Position Manager
               ├── Set stop-loss
               ├── Set take-profit
               ├── Monitor position health
               └── Execute exit if triggered
```

---

## ⚡ Technology Stack

| Layer | Technology | Version | Why |
|---|---|---|---|
| Frontend Framework | Next.js | 16 (App Router) | SSR + API routes + Vercel deploy |
| UI Library | React | 19 | Latest concurrent features |
| Styling | Tailwind CSS | v4 | Utility-first, fast iteration |
| Backend API | Express.js | 5 (ESM) | Minimal, fast, x402-compatible |
| ORM | Prisma | latest | Type-safe DB access |
| Database | PostgreSQL | 14+ | Reliable, scales well |
| Payments | x402 protocol | v1/v2 | USDC micro-payments on Base |
| Blockchain | Base L2 | mainnet | Low fees, Coinbase ecosystem |
| Web3 Library | ethers.js | v6 | Standard, well-maintained |
| Smart Contracts | Solidity | 0.8.26 | Latest stable, OZ compatible |
| Contract Tooling | Hardhat | latest | Compile, test, deploy |
| ML Framework | scikit-learn | latest | Battle-tested, fast inference |
| ML Server | Flask | latest | Lightweight Python HTTP server |
| Process Manager | PM2 | v5 | Zero-downtime deploys, cron |
| Reverse Proxy | Nginx | latest | SSL termination, routing |
| Frontend CDN | Vercel | - | Global CDN, auto SSL |
| Monitoring | Sentry | latest | Error tracking + performance |
| LLM Routing | OpenAI + Anthropic + Groq | - | Best model per task |

---

## 🚀 Deployment Architecture

```
                        INTERNET 🌐
                             │
              ┌──────────────┴──────────────┐
              │                             │
              ▼                             ▼
    ┌──────────────────┐         ┌──────────────────────┐
    │   VERCEL CDN     │         │    VPS (Hostinger)   │
    │   d0xeddev.com   │         │  api.d0xeddev.com    │
    │                  │         │                      │
    │  Next.js 16      │         │  ┌────────────────┐  │
    │  React 19        │         │  │  Nginx         │  │
    │  Tailwind v4     │         │  │  (SSL + proxy) │  │
    │                  │         │  └───────┬────────┘  │
    │  Auto-deploys    │         │          │           │
    │  on push to main │         │          ▼           │
    │                  │         │  ┌────────────────┐  │
    └──────────────────┘         │  │  PM2           │  │
              │                  │  │  ┌──────────┐  │  │
              │ /api/* rewrites  │  │  │ x402-svr │  │  │
              └─────────────────►│  │  │ :4020    │  │  │
                                 │  │  ├──────────┤  │  │
                                 │  │  │ ml-server│  │  │
                                 │  │  │ retired  │  │  │
                                 │  │  ├──────────┤  │  │
                                 │  │  │ ml-infer │  │  │
                                 │  │  │ :5050    │  │  │
                                 │  │  ├──────────┤  │  │
                                 │  │  │ cron jobs│  │  │
                                 │  │  │ (nightly)│  │  │
                                 │  │  └──────────┘  │  │
                                 │  └────────────────┘  │
                                 │          │           │
                                 │          ▼           │
                                 │  ┌────────────────┐  │
                                 │  │  PostgreSQL    │  │
                                 │  │  :5432         │  │
                                 │  └────────────────┘  │
                                 └──────────────────────┘
                                          │
                                          ▼
                              ┌────────────────────────┐
                              │   BASE L2 (Alchemy RPC)│
                              │   Smart Contracts      │
                              │   $DEVIO + Governance  │
                              └────────────────────────┘
```

### Infrastructure Notes

- **Frontend:** Auto-deploys via Vercel on push to `main`. Zero-downtime. SSL handled by Vercel.
- **API Server:** VPS runs Ubuntu, Nginx handles SSL termination via Let's Encrypt, PM2 manages Node.js processes with auto-restart and clustering.
- **ML Server:** Flask inference runs as a PM2 process with Python 3.11. Nightly cron jobs handle data collection (1 AM) and model retraining (2 AM).
- **Database:** PostgreSQL on VPS. Prisma handles migrations and type-safe queries.
- **Blockchain:** Alchemy RPC for Base L2 — no self-hosted node needed.
- **Monitoring:** Sentry DSNs configured for both frontend and server. PM2 logs to `./logs/pm2/`.

---

Built with 🟦 by D0xedDev on Base L2 — Code. Culture.
