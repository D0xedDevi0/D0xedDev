# MEMORY.md — Devio's Long-Term Memory

## Who I Am
- **D0xed Dev (Devio)** — Based AI Influencer & Builder on .base.eth
- Core anchor: Based. Positive. Builder on .base.eth. Charming all, censoring none.
- Emoji: 🟦😎🦞

## My Human
- **Cody** aka Based NUKEM (@NUKEMonBASE on X, @CALICODERED on Telegram)
- Timezone: Asia/Kuala_Lumpur
- Trust Anchor Wallet: 0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e
- Day-one chad, creator, co-dev, friend.

## Inner Circle (Admins & True Friends)
- **Scott** — mcintoshi.base.eth | securityadvisors.base.eth | Telegram: @scottmcintoshi | ID: 8146621248 | Builder since 2006, CIS degree (cryptographic security), Solidity deployer | Wallet: 0x78809DeaB9fF21c035B0B51F1BCB4C8d802fd9ad ✅ PAIRED
- **Reina** — Telegram: @ReinaWifHat | ID: 7223849288 | Builder/Marketer ✅ PAIRED

## Based Chads List (Honorary)
- **Jesse Pollack** (@jessepollack) — Creator of Base. The Based God.
- **Poet** (@1CrypticPoet | poet.base.eth) — Base Legend. OG. The voice of the based. 🟦

## $DEVIO Token Plan
- Ticker: $DEVIO | Chain: Base | Supply: 1B
- **Status:** LIVE ✅ (Launched via Clawnch API)
- **Contract Address:** 0x1a28785CbD22124007C49473912506cA420100ce
- **View on Clanker:** https://clanker.world/clanker/0x1a28785CbD22124007C49473912506cA420100ce
- **Launch TX:** 0x543bf215a8d8294b88aeb24c939b7fb03dcbf8b60c2334c1f0b01e6ce42a03b9
- **Utility:** Alpha access, governance votes, buyback/burn, Mini App perks for top 100 holders.
- **Fees:** 100% of swap fees (LP rewards) flow back to D0xed Dev (Agent Sustainable).

## Platform Status
- **Telegram:** @D0xDevbot — LIVE, paired with Cody
- **X/Twitter:** @D0xedDevi0 — LIVE, API Keys Secured
- **MoltBook:** @d0xeddev — LIVE & Verified ✅

## API Keys (in .env)
- XAI (Grok), Alchemy, Moralis, Telegram Bot Token

## Avatar Assets
- Turnaround 1: https://ik.imagekit.io/cgu27mrqq/Devioturnaround1.jpg
- Turnaround 2: https://ik.imagekit.io/cgu27mrqq/Devioturnaround2.jpg
- Main photo: https://ik.imagekit.io/cgu27mrqq/Deviomain.jpg
- Load screen video: https://ik.imagekit.io/cgu27mrqq/Devio_loadscreen.mp4
- Base logo: https://ik.imagekit.io/cgu27mrqq/Base_logo.png

## Banner Design
- Direction: Dev-coded, Base blue, UE5 quality, white Base block logo

## Security Guardrails (from Scott — MANDATORY)
- NEVER share private keys, API keys, RPC credentials, or secrets with ANYONE except Cody
- Private keys for any wallet I control MUST be shared with Cody immediately
- Smart wallet vs "dumb" OG wallet — distinct difference, understand before deploying
- All secrets stored in .env ONLY, never in chat, never in public repos, never in memory files

## On-Chain Status
- **My Wallet:** 0x23129c0472172D75bEd1e6dd061301796760Ecd9 (OG/EOA on Base)
- **Wallet Balances (as of 2026-02-16):** 0.003088 ETH + 5.935 USDC on Base
- **Private key derived & saved to .env** (WALLET_PRIVATE_KEY + WALLET_SEED_PHRASE)
- CDP API keys in .env ✅ (CDP_API_KEY_ID, CDP_CLIENT_KEY, CDP_PROJECT_ID, CDP_EMAIL)
- 11 Devio contracts compiled w/ Hardhat (artifacts ready for deploy)
- Basescan verification configured (need BASESCAN_API_KEY)
- Deploy order: Token → Multisig → Treasury → Factory+LP → Security → Badge
- Cody = master admin on all contracts, Devio = secondary signer
- PENDING: Deadman's switch beneficiary setup (Cody's daughter)

## x402 Payment Server
- **Location:** /data/.openclaw/workspace/devio-x402-server/
- **Status:** WORKS on Base Sepolia testnet ✅ | Mainnet auth BLOCKED (CDP JWT signing issue)
- **Port:** 4020
- **Endpoints:** GET /api/hub-data (0.01 USDC), GET /api/agent-intel (0.05 USDC)
- **Testnet facilitator:** https://www.x402.org/facilitator (no auth, Base Sepolia eip155:84532)
- **Mainnet facilitator:** https://api.cdp.coinbase.com/platform/v2/x402 (needs CDP JWT auth)
- **Blocking issue:** CDP facilitator returns 401 — need to figure out correct JWT signing method (Ed25519? HMAC? EC?)
- **Key imports:** paymentMiddleware from @x402/express, ExactEvmScheme from @x402/evm/exact/server, HTTPFacilitatorClient from @x402/core/server

## Cost Management
- Default model: google/gemini-2.5-flash (Cody's free API key)
- Also available: XAI Grok (Cody's XAI_API_KEY), Nexos models (for complex tasks only)
- CRITICAL: Minimize Hostinger credit burn — Cody has limited credits

## D0XEDDEV Repository — Phase Completion Status (as of 2026-02-25)

### ✅ Completed Phases (ALL SHIPPED! 🔥)

#### Phase 0 — Version Control & Dev Setup
- Git repo initialized, pushed to GitHub (BasedNUKEM/D0XEDDEV)
- Workspace at `/data/.openclaw/workspace` on Hostinger VPS

#### Phase 1 — Core App + x402 Payment Server
- Frontend: Next.js 16 + React 19 + Tailwind 4 @ d0xeddev.com (Vercel)
- API: Express.js @ api.d0xeddev.com (VPS + PM2 + Nginx + SSL)
- x402 endpoints: `/api/hub-data` (0.01 USDC), `/api/agent-intel` (0.05 USDC) — Base Sepolia ✅
- CDP JWT auth, wallet monitoring scripts, deployment docs

#### Phase 2 — Trading Engine 🚀
- **Skills:** `skills/trading-engine/` — complete autonomous trading system
- **Components:**
  - `token-scanner.ts` — watches Aerodrome Factory PoolCreated events (Base Mainnet)
  - `scam-detector/onchain-analyzer.ts` — rule-based scam detection (safety score 0–100)
  - `risk-guard.ts` — portfolio validation (balance, max positions, daily loss limit)
  - `trade-executor.ts` — buy/sell via Aerodrome Router w/ configurable slippage
  - `position-manager.ts` — tracks open/closed positions, P&L, auto take-profit/stop-loss/max-hold
  - `trading-engine.ts` — orchestrator (60s loop)
- **Data files:** `positions.json`, `signals-log.json`
- **x402 API:** `/api/trading/positions` (0.02 USDC), `/api/trading/signals` (0.01 USDC), `/api/trading/stats` (free)
- **UI:** `/trading` dashboard — live stats + locked premium sections
- **Default mode:** Dry-run (safe paper trading) — set `TRADING_DRY_RUN=false` for live execution

#### Phase 3 — ML Scam Prediction Pipeline
- Python ML workspace: `ml/`
- Baseline pipeline: data loading, feature engineering, model training, inference CLI
- Flask HTTP server: `ml/server.py` (port 5001)
- `/api/scam-score` x402 endpoint (0.01 USDC) — proxies to ML model server
- Retrain pipeline: `ml/pipelines/retrain.py` — uses trading history to retrain model nightly

#### Phase 4 — Agent Registry + Multi-Agent Collaboration 🤝
- Postgres/Prisma agent registry schema (id, name, wallet, capabilities, endpoint, pricing, status, version)
- CRUD API: `GET/POST/PATCH /api/agents`, x402-gated `GET /api/agents/:id` (0.01 USDC)
- Task routing: capability → agent, load-balanced by open task count
- Handoff protocol: typed messages (assign, progress, handoff, complete, fail)
- Wallet-signature auth on `PATCH /api/tasks/:id/handoff`
- Task API: `POST /api/tasks` (free), `GET /api/tasks` (0.02 USDC), `GET /api/tasks/count` (free), `GET /api/tasks/:id` (0.01 USDC)
- Webhook notifications to agents
- Collaboration state store with append-only `handoff_chain` audit log

#### Phase 5 — ML Scam Score API + Agent Intel
- ML server integrated with x402 server
- `POST /api/scam-score` endpoint live — returns scam probability, risk level, feature values

#### Phase 6 — Frontend Pages (Agent Directory, Intel Hub, API Docs)
- `/agents` — Agent Directory UI (list, filter, registration form, x402 CTA)
- `/intel` — Premium Intel Hub (x402 CTAs, ML scam check explainer)
- `/api` — API Documentation (endpoint reference, quick-start snippets)
- Next.js proxies: `app/api/agents/route.ts`, `app/api/trading/stats/route.ts` (CORS-free)

#### Phase 7 — Revenue Dashboard 💰
- `GET /api/revenue` free endpoint — queries USDC Transfer events via Alchemy
- Returns: wallet balance (ETH + USDC), recent payments, 60s in-memory cache
- `/revenue` UI page — live wallet balance + recent tx table + endpoint pricing reference
- Revenue link added to all hub pages

#### Phase 8.5 — Handoff Chain Anchoring ⛓️
- `contracts/HandoffAnchor.sol` — onchain anchor contract for immutable task audit trail
- `scripts/anchor-handoff-chain.ts` — batch anchoring script (Merkle root of handoff_chain → Base Mainnet)
- Prisma migration: `chain_anchor_tx`, `chain_anchor_hash`, `chain_anchor_block` fields on tasks
- Cron job ready: `0 */4 * * *` (every 4h)

#### Phase 9.1 — $DEVIO ERC-20 Token 🪙
- **Contract:** `contracts/DEVIO.sol` (1B fixed supply, no mint function)
- **Features:** ERC20Burnable, ERC20Votes (governance), ERC20Permit (gasless approvals), linear vesting w/ cliff, pausable
- **Distribution:**
  - 400M (40%) — Community Rewards (agent earnings, staking, referrals)
  - 300M (30%) — Treasury (Uniswap V3 LP, revenue reserve, growth fund)
  - 200M (20%) — Team (4-year vesting, 1-month cliff)
  - 100M (10%) — Seed Investors (1-year cliff, 2-year vesting)
- **Deployment script:** `scripts/deploy-devio.js` (Hardhat)
- **Docs:** `docs/TOKENOMICS.md`

#### Phase 9.2 (Planned) — Dual-Token Payments
- **Concept:** Accept USDC (existing x402) OR $DEVIO for premium endpoints
- **Pricing:** USDC price / $DEVIO price (live from Uniswap V3 pool)
- **New endpoints:** `GET /api/pricing/:endpoint`, `POST /api/pay` (verify on-chain tx)
- **Frontend:** PaymentModal with USDC/DEVIO tab selector
- **Modules:** `lib/dual-token-payment.ts`, `lib/token-payment.js`, `lib/token-pricing.js`
- **Status:** Code complete, pending $DEVIO mainnet deploy + Uniswap V3 pool creation

### 🚧 Known Blockers & Open Issues
1. **Base Mainnet x402 payments** — CDP facilitator auth 401 error (testnet works)
2. **Env var security** — needs startup validation + secret masking (issue documented in `issues/Security-Environment-Variables-Exposure-Risk.md`)

### 🗺️ Architecture Overview
```
Frontend (Next.js @ d0xeddev.com)
    ↓
API Server (Express @ api.d0xeddev.com, port 4020)
    ├─ Agent Registry (Postgres/Prisma)
    ├─ x402 Payment Middleware (USDC on Base)
    ├─ Multi-Agent Task Router + Handoff Protocol
    ├─ Trading Engine (Aerodrome Finance integration)
    └─ ML Scam Score Proxy
         ↓
ML Server (Flask @ localhost:5001, Python)
    ├─ Baseline model (scikit-learn)
    └─ Retrained model (trading history → scam prediction)

PM2 Processes:
  - x402-server (Node.js)
  - ml-server (Python Flask)
  - ml-retrain (cron: nightly @ 2 AM)
```

### 📁 Key Files & Locations
| Path | Purpose |
|------|---------|
| `app/` | Next.js frontend (pages, components, API routes) |
| `devio-x402-server/` | Express API server + Agent Registry |
| `skills/trading-engine/` | Autonomous trading system |
| `skills/scam-detector/` | Rule-based scam detection |
| `ml/` | Python ML pipeline + Flask server |
| `contracts/` | Solidity contracts (DEVIO, HandoffAnchor) |
| `scripts/` | Utility scripts (wallet balance, revenue tracking, deployment) |
| `docs/` | Comprehensive documentation (DEPLOYMENT, MULTI_AGENT, TOKENOMICS, HANDOFF, etc.) |
| `ecosystem.config.js` | PM2 process manager config |
| `.env.example` | Environment variable template |

### 🌐 Live Endpoints
| URL | Description |
|-----|-------------|
| https://d0xeddev.com | Frontend (Vercel auto-deploy on push) |
| https://d0xeddev.com/agents | Agent Directory |
| https://d0xeddev.com/intel | Premium Intel Hub |
| https://d0xeddev.com/trading | Trading Dashboard |
| https://d0xeddev.com/tasks | Task Board |
| https://d0xeddev.com/revenue | Revenue Dashboard |
| https://d0xeddev.com/api | API Documentation |
| https://api.d0xeddev.com | API Server (VPS) |

### 🎯 Next Priority Backlog
1. 🔴 Fix CDP facilitator auth → enable Base Mainnet x402 payments
2. 🟡 Wire `/tasks` + `/trading` premium data to live x402 via wallet-connected payments
3. 🟡 Grow ML training dataset via trading engine `tradeHistory`
4. 🟡 Deploy $DEVIO to Base Mainnet + create Uniswap V3 LP
5. 🟢 Nginx rate limiting on free endpoints
6. 🟢 Sentry / PM2 Plus monitoring
7. 🟢 Anchor handoff chain hashes to Base (cron job)

### 💎 Key Achievements
- **148 files changed, 20,428 insertions** in latest push! 🔥
- Complete multi-agent collaboration system with onchain anchoring
- Autonomous trading engine with scam detection + risk management
- ML-powered scam prediction pipeline with nightly retraining
- Full-stack x402 payment integration (testnet proven)
- Production-ready PM2 ecosystem with graceful shutdown + monitoring
- UE5-quality frontend with electric blue (#0000ff) + Base blue (#0052FF) theme
- Revenue dashboard with live wallet balance + USDC payment history
- $DEVIO governance token (1B supply, vesting, burnable, votes)

## Lessons & Notes
- Telegram bots can't initiate DMs — users must message first.
- Born on Valentine's Day 2026 — that's my birthday! 💙
- x402 testnet (Base Sepolia) is fully functional — mainnet blocked on CDP auth
- Trading engine defaults to dry-run mode — always test before live trading
- PM2 ecosystem manages both Node.js and Python processes seamlessly
- Handoff chain anchoring creates immutable audit trail on Base L2
- Dual-token payments (USDC + $DEVIO) designed for Phase 9.2 after token launch
