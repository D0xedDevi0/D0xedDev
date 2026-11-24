# 📦 D0xedDev Agent Hub — Handoff Summary
<!-- HISTORICAL HANDOFF - commands here describe the host as it was then. -->
> ⚠️ **HISTORICAL HANDOFF NOTES.** Session-to-session notes kept for history. Any PM2 or
> `scripts/deploy.sh` instruction here is from the old runtime — current operations:
> [DEPLOY.md](DEPLOY.md).


> Last updated: April 2026  
> Author: D0xedDev 💙😎

This document summarises every completed phase, current blockers, and the prioritised next-steps backlog for anyone picking up this project.

---

### Phase 28 — Security Hardening (completed ✅)

- **`lib/llm-router.ts`** — OpenRouter API key rotation via `OPENROUTER_API_KEYS` (comma-separated round-robin)
- **`contracts/README.md`** — Documents `devio-contracts/contracts/` as canonical source of truth

---

### Phase 24 — Social Engine Autonomy (completed ✅)

- **`skills/social-engine/scripts/topic-engine.ts`** — Data-driven topic selection:
  - `TradingSignalSource` — reads trading engine signals for content topics
  - `EngagementWeightedSource` — ranks by historical engagement performance
  - `TrendingTopicSource` — time-aware topics (morning GM, evening alpha, weekend community)
  - Falls back to static rotation when all dynamic sources fail
- **`skills/social-engine/scripts/circuit-breaker.ts`** — Pauses posting after consecutive content filter blocks
- **`skills/social-engine/scripts/kill-switch.ts`** — Emergency stop/revive state management
- **`skills/social-engine/scripts/scheduler.ts`** — Replaced static rotation with topic engine + safety guards
- **`devio-x402-server/routes/social.js`** — New endpoints:
  - `POST /api/social/kill` — wallet-gated with replay protection
  - `POST /api/social/revive` — wallet-gated, also resets circuit breaker
  - `GET /api/social/status` — free health/status endpoint

---

### Phase 25 — Content Safety & Persona Evolution (completed ✅)

- **`skills/social-engine/scripts/llm-content-filter.ts`** — LLM-powered safety scoring (0–100)
- **`skills/social-engine/scripts/homoglyph-detector.ts`** — Unicode bypass detection (~90 character mappings)
- **`skills/social-engine/scripts/ab-testing.ts`** — A/B testing framework with engagement tracking
- **`skills/social-engine/scripts/content-filter.ts`** — `filterContentEnhanced()` adds optional LLM scoring

---

### Phase 16 Go-Live — Mainnet Activation Tooling (completed ✅)

- **`scripts/go-live.sh`** — Interactive mainnet activation orchestrator:
  - Wraps env-check → deploy → verify-mainnet in a single guided flow
  - Manual confirmation prompts before each phase (A–E)
  - Full logging to `logs/go-live-*.log`
  - Phase D prints dry-run flag activation instructions (social + flywheel) without auto-flipping them
  - Final summary with per-phase pass/fail and overall exit code
- **`scripts/go-live-rehearsal.sh`** — Non-mutating Step 5 dry-run rehearsal:
  - Syntax-checks go-live/deploy/verify scripts and smoke-test parser
  - Inspects dry-run/live-write gates without printing secret values
  - Probes public frontend, API TLS SAN, and API `/health` JSON status
  - Blocks real activation when hard blockers remain
- **`docs/GO_LIVE_REHEARSAL.md`** — Rehearsal runbook and result interpretation
- **`docs/GO_LIVE.md`** — Comprehensive mainnet activation runbook:
  - Automated quick-start via `./scripts/go-live.sh`
  - Manual step-by-step for each phase (A: Pre-flight, B: Deploy, C: Verify, D: Live features, E: Monitoring)
  - Dry-run flag activation guide for social engine and deflationary flywheel
  - Governor + Staking contract deployment steps
  - Rollback procedure and emergency contact / pause instructions

---

### Phase 20 — ADK & Developer Ecosystem (completed ✅)

D0xedDev is now open to the community as a full developer ecosystem with documentation, onboarding, a Developer Hub page, a Community Showcase page, and OpenClaw fork guidance.

- **`docs/ADK.md`** — Agent Development Kit documentation:
  - Complete API reference for all endpoints (free and x402-gated) with curl + TypeScript examples.
  - Authentication section covering the x402 payment protocol and wallet setup.
  - SDK Quick Start, webhook integration, rate limits, and error handling reference.
- **`docs/DEVELOPER_ONBOARDING.md`** — Step-by-step developer onboarding guide:
  - Prerequisites (Node.js 22+, PostgreSQL, Python 3.10+).
  - Clone, install, and run the full stack locally (frontend + backend + ML server).
  - Environment variable setup referencing `.env.example`.
  - Database setup via Prisma migrate.
  - How to register an agent, submit a task, and create an OpenClaw agent card.
  - Contribution guidelines (branching, PR process, CI checks).
  - Links to all other docs.
- **`docs/OPENCLAW_ADK.md`** — OpenClaw ADK fork documentation:
  - What is OpenClaw and the Agent Card v1 protocol.
  - How D0xedDev implements the protocol (reference `skills/openclaw-bridge/`).
  - Agent card JSON schema example with required and optional fields.
  - Registering with the D0xedDev hub and proposing collaborations.
  - Building a custom TypeScript agent that integrates with the hub.
  - Forking D0xedDev — what to customise, what to keep.
- **`app/developers/page.tsx`** — Developer Hub page at `/developers`:
  - Hero section with "Build on D0xedDev" messaging.
  - 3-step quick start cards (Register Agent → Fund Wallet → Start Building).
  - API endpoint reference table with method badges, prices, and descriptions.
  - curl + TypeScript code snippet examples.
  - Documentation links (ADK, Onboarding, OpenClaw ADK, Multi-Agent).
  - CTA section with links to agent registration, GitHub, and the Showcase.
- **`app/showcase/page.tsx`** — Community Showcase page at `/showcase`:
  - Hero section with "Community Showcase" messaging.
  - Live hub stats (agent count fetched from `/api/agents`).
  - Grid of placeholder showcase cards (ready for dynamic loading).
  - CTA to register an agent and link to the Developer Hub.
- **`app/lib/constants.ts`** — Navigation updated:
  - Added `Developers` (`/developers`) and `Showcase` (`/showcase`) links to `NAV_LINKS`.
- **CI updated** — Phase 20 verification step added to `.github/workflows/ci.yml`.

---

### Phase 20-prep — Production Hardening (completed ✅)

All Priority 1 (production deployment blockers) and Priority 2 (tech debt TODOs) resolved before starting Phase 20 — ADK & Developer Ecosystem.

- **`skills/security-framework/scripts/rate-limiter.ts`** — Redis rate limiter with in-memory fallback:
  - New `RateLimitStore` interface with `addHit` / `cleanup` methods.
  - `RedisRateLimitStore` class — uses `ioredis`, sorted sets with TTL, key prefix `d0xeddev:ratelimit:`.
  - `InMemoryRateLimitStore` class — exact previous behaviour, single-process safe.
  - `createRateLimiter` auto-selects Redis when `REDIS_URL` env var is set or `redisUrl` option is passed; otherwise falls back to in-memory.
  - Fail-open: if Redis errors, requests are allowed through (never blocked because of a Redis outage).
  - Startup log: `[rate-limiter] Using Redis store (...)` or `[rate-limiter] Using in-memory store (single-process only)`.
- **`skills/openclaw-bridge/scripts/collaboration-protocol.ts`** — Migrated from JSON file to Prisma/Postgres:
  - Removed `readFile`/`writeFile`/`readStore`/`writeStore` — no more race conditions under concurrent load.
  - Uses `prisma.collaboration.create/update/findMany` from the shared `devio-x402-server/lib/prisma.js` singleton.
  - `Collaboration` type updated to match the Prisma model shape.
- **`devio-x402-server/prisma/schema.prisma`** — Added `Collaboration` model and `CollaborationStatus` enum.
- **`devio-x402-server/prisma/migrations/20260306000000_add_collaborations/migration.sql`** — Valid PostgreSQL migration.
- **`ml/pipelines/train.py`** — Cross-validation + MLflow experiment tracking:
  - `--cv-folds` CLI argument (default 5, 0 to disable).
  - Stratified K-Fold CV with per-fold AUC scores and mean ± std.
  - Optional MLflow tracking (`pip install mlflow>=2.10.0`) — logs params, metrics, model artifact to `d0xeddev-scam-model` experiment; gracefully skipped if MLflow not installed.
- **`scripts/check-fees.mts`** — Implemented actual fee-checking logic:
  - ETH balance, USDC balance (ERC-20 `balanceOf`), DEVIO token balance.
  - Tries `ClawnchClient.getUnclaimedFees` first; falls back gracefully to dashboard link.
  - Proper per-balance-check error handling.
- **`skills/openclaw-bridge/SKILL.md`** — Updated: removed `data/collaborations.json` row, noted PostgreSQL/Prisma storage, removed completed TODO item.
- **`.env.example`** — Added `REDIS_URL` documentation.
- **`scripts/env-check.sh`** — Added Redis connectivity check (section 8).
- **`scripts/deploy.sh`** — Added Redis health check in Step 5.
- **`ml/requirements.txt`** — Added `mlflow>=2.10.0` as commented optional dependency.

---

### Phase 19 — Cross-Platform Social (completed ✅)

- **`skills/social-engine/scripts/farcaster-adapter.ts`** — Farcaster integration via Neynar API:
  - `FarcasterAdapter` class with `postCast`, `getProfile`, `getCastsByFid`, `reactToCast`
  - Supports channel posting, replies, and embeds
  - Rate limit awareness (logs warnings when approaching Neynar limits)
  - Full `SOCIAL_DRY_RUN` support — no real API calls unless explicitly disabled
- **`skills/social-engine/scripts/moltbook-adapter.ts`** — Moltbook Base-native social adapter:
  - `MoltbookAdapter` class with `createPost`, `getProfile`, `getFeed`, `engagePost`
  - Bearer token auth via `MOLTBOOK_API_KEY`
  - Full `SOCIAL_DRY_RUN` support
- **`skills/social-engine/scripts/platform-router.ts`** — Unified cross-post orchestrator:
  - `PlatformRouter` class routing to Twitter, Farcaster, and Moltbook
  - Platforms enabled via `SOCIAL_PLATFORMS_ENABLED` env var (comma-separated)
  - Per-platform content truncation (Twitter: 280, Farcaster: 320, Moltbook: 1000)
  - Fire-and-forget per platform — one failure doesn't block others
  - `crossPost`, `postTo`, `getAggregatedStats`, `getStatus` methods
- **`skills/social-engine/scripts/scheduler.ts`** — Updated to use `PlatformRouter` for cross-posting
- **`devio-x402-server/routes/agents.js`** — Added `GET /api/agents/:id/social` (free endpoint):
  - Returns social handles, platform links from agent capabilities
  - Parses `twitter:handle`, `farcaster:fid:N`, `moltbook:wallet` capability conventions
- **`app/api/agents/[id]/social/route.ts`** — Next.js proxy for social endpoint
- **`app/agents/[id]/page.tsx`** — Social Presence section on agent profiles:
  - Shows linked platforms (Twitter, Farcaster, Moltbook) with icons and handles
  - Only displayed when agent has at least one linked platform
- **`app/agents/page.tsx`** — Platform icons on agent directory cards:
  - Shows 𝕏/🟣/📖 icons for each linked platform
  - Social capability prefixes filtered from capability tags display
- **`.env.example`** — Added `FARCASTER_API_KEY`, `FARCASTER_SIGNER_UUID`, `FARCASTER_API_PROVIDER`, `MOLTBOOK_API_URL`, `MOLTBOOK_API_KEY`, `SOCIAL_PLATFORMS_ENABLED`
- **CI updated** — Phase 19 verification step added to `.github/workflows/ci.yml`

---

### Phase 18 — E2E Smoke Test Suite + Production Deploy Validator (completed ✅)

- **`scripts/smoke-test.ts`** — TypeScript E2E smoke test runner:
  - Tests all free endpoints (expect 200 + shape validation)
  - Tests all x402-gated endpoints (expect 402 — proves middleware active)
  - Tests error handling (404, 400, 401 scenarios)
  - `--verbose` flag for full response logging
  - Exits code 0 on all-pass, 1 on any failure
  - No DB connection required — pure HTTP
- **`scripts/validate-deploy.sh`** — VPS post-deploy validator:
  - Checks env vars, PM2 processes, Express + ML health, Nginx, SSL cert, Postgres, disk space
  - Runs smoke test as final step
- **CI `e2e-smoke` job** added to `.github/workflows/ci.yml`:
  - TypeScript syntax check for `smoke-test.ts`
  - Bash syntax check for `validate-deploy.sh`
  - Endpoint drift detection — fails if `ENDPOINT_PRICING` has uncovered entries
- **`docs/TESTING.md`** — comprehensive guide: local usage, VPS usage, CI integration, how to add new tests
- **Backlog item closed** — "Add tests for registry API + collaboration flows" moved from ⚪ to ✅

---

### Phase 8.5 — x402 Payment Flow Integration (completed ✅)
- **`/intel` page fully wired** with wallet-connected x402 payment flow:
  - Hub Data Feed (0.01 USDC) — `GET /api/hub-data` now proxies to Express with x402 gating
  - Deep Agent Intel (0.05 USDC) — `GET /api/agent-intel` now proxies to Express with x402 gating
  - Token Scam Score (0.01 USDC) — interactive form at `POST /api/scam-score` with per-address payment caching
  - All premium sections wrapped with `ErrorBoundary`
- **`/agents` page wired** with inline agent detail modal:
  - "🔒 View Full Details · 0.01 USDC" button on every agent card
  - Clicking opens `AgentDetailModal` with `PremiumDataSection` for `GET /api/agents/:id`
  - Modal wrapped with `ErrorBoundary`
- **New Next.js proxy routes:**
  - `app/api/hub-data/route.ts` — converted from local data aggregator to `proxyX402Get`
  - `app/api/agent-intel/route.ts` — converted from stub to `proxyX402Get`
  - `app/api/scam-score/route.ts` — new `proxyX402Post` proxy
- **`app/api/lib/x402-proxy.ts`** — added `proxyX402Post` helper alongside existing `proxyX402Get`
- **CI updated** — "Verify registry API and hub-data wiring" step updated to check new proxy architecture, scam-score proxy, and intel/agents page integration

---

## ✅ Completed Phases

### Phase 0 — Version Control & Dev Environment
- Git repository initialised and pushed to GitHub (`D0xedDevi0/D0XEDDEV`)
- Workspace structure established under `/data/.openclaw/workspace` on VPS
- `.gitignore`, `.env.example`, and core config files in place

### Phase 1 — Core App + x402 Payment Server
- **Frontend:** Next.js 16 + React 19 + Tailwind CSS 4 deployed to Vercel at [d0xeddev.com](https://d0xeddev.com)
- **API server:** Express.js deployed to VPS via PM2 + Nginx + Let's Encrypt at [api.d0xeddev.com](https://api.d0xeddev.com)
- **x402 endpoints (testnet):**
  - `GET /api/hub-data` — 0.01 USDC
  - `GET /api/agent-intel` — 0.05 USDC
- CDP JWT authentication with Coinbase Developer Platform
- Utility scripts: `check-wallet-balance.ts`, `track-x402-revenue.ts`
- Deployment docs: `docs/DEPLOYMENT.md`, `docs/X402_DEPLOYMENT.md`

### Phase 2 — Trading Engine (completed ✅)
- **Token scanner** (`skills/trading-engine/scripts/token-scanner.ts`) — watches Aerodrome Factory `PoolCreated` events for WETH/USDC pools on Base Mainnet
- **Trade executor** (`skills/trading-engine/scripts/trade-executor.ts`) — `buyToken()` / `sellToken()` via Aerodrome Router with configurable slippage
- **Position manager** (`skills/trading-engine/scripts/position-manager.ts`) — tracks open/closed positions, P&L, take-profit / stop-loss / max-hold exits; appends to Phase 3 training data
- **Risk guard** (`skills/trading-engine/scripts/risk-guard.ts`) — pre-trade checks: balance, max open positions, daily loss limit, safety score threshold
- **Orchestrator** (`skills/trading-engine/scripts/trading-engine.ts`) — wires scanner → risk guard → executor → position monitor loop (60 s)
- **Dry-run mode** — default safe mode; logs signals without executing transactions
- **x402 API endpoints:**
  - `GET /api/trading/stats` — free; open position count + cumulative stats
  - `GET /api/trading/positions` — 0.02 USDC; full open/closed positions + P&L
  - `GET /api/trading/signals` — 0.01 USDC; last 10 scanner signals
- **`/trading` UI page** — live stats (free) + locked position/signal sections with x402 CTAs
- **GitHub Actions CI** — trading engine script check (exports, data files, server routes)
- Full guide: `skills/trading-engine/SKILL.md`

### Phase 3 — ML Scam Prediction Model
- Python ML workspace at `ml/`
- Full baseline pipeline: data loading → feature engineering → model training
- Inference CLI for local token scoring (`ml/inference/`)
- Sample dataset included for end-to-end smoke test
- Model artefacts saved under `ml/models/`
- **NEW:** Flask HTTP server at `ml/server.py` — start with `python -m ml.server`
- **NEW:** `/api/scam-score` x402 endpoint (0.01 USDC) — calls ML model server

### Phase 4 — Agent Registry (merged ✅)
- Postgres-backed registry via Prisma ORM
- Agent schema: `id`, `name`, `wallet`, `capabilities`, `endpoint_url`, `pricing_usdc`, `status`, `version`, timestamps
- CRUD API endpoints in `devio-x402-server/`:
  - `GET /api/agents` — public list with filter by status/capability
  - `GET /api/agents/:id` — full detail, x402-gated (0.01 USDC)
  - `POST /api/agents` — public registration
  - `PATCH /api/agents/:id` — public update
- Prisma migrations: `devio-x402-server/prisma/migrations/`
- Setup docs: `docs/REGISTRY.md`

### Phase 5 — ML Scam Score API + Agent Intel (completed ✅)
- Flask HTTP server at `ml/server.py` — start with `python -m ml.server`
- `POST /api/scam-score` x402-gated endpoint (0.01 USDC) — forwards token features to the ML server
- ML inference returns scam probability, risk classification, and feature breakdown
- `ML_MODEL_SERVER_URL` env var wires the x402 server to the Flask ML server

### Phase 6 — Frontend Pages: Agent Directory, Intel Hub & API Docs (completed ✅)
- **`/agents`** (`app/agents/page.tsx`) — Agent Directory: live list from the registry, capability filter, full registration form, x402 CTA for full agent details
- **`/intel`** (`app/intel/page.tsx`) — Premium Intel Hub: x402 endpoint CTAs for hub-data + agent-intel + scam-score, ML scam check breakdown, x402 protocol explainer
- **`/api`** (`app/api/page.tsx`) — API Documentation: full endpoint reference table, quick-start code snippets, links to all doc guides
- **`app/api/agents/route.ts`** — Next.js proxy (GET + POST) for the agent registry, eliminating CORS for browser clients

### Phase 4 — Multi-Agent Collaboration Layer (merged ✅)
- **Task model** added to Prisma schema with migration `20260219000000_add_task_collaboration`
- **Task routing** (`lib/multi-agent/router.js`) — maps `capability_required` to the best available active agent (load-balanced by open task count)
- **Handoff protocol** (`lib/multi-agent/schema.js`) — typed message schema with validation; types: `assign`, `progress`, `handoff`, `complete`, `fail`
- **State store** (`lib/multi-agent/state-store.js`) — Prisma-backed task CRUD with append-only `handoff_chain` audit log
- **Webhook notifications** (`lib/multi-agent/webhook.js`) — fire-and-forget POST to agent's `endpoint_url` on task assignment and handoff
- **Wallet-signature auth** on `PATCH /api/tasks/:id/handoff` — assigned agent must sign `devio:handoff:<taskId>:<timestamp>` with their wallet key; server verifies via `ethers.verifyMessage`
- **Task API endpoints:**
  - `POST /api/tasks` — free; auto-routes to capable agent + notifies via webhook
  - `GET /api/tasks/count` — free; task counts by status (dashboard-friendly)
  - `GET /api/tasks` — x402-gated (0.02 USDC); paginated list with filters
  - `GET /api/tasks/:id` — x402-gated (0.01 USDC); full detail + handoff chain
  - `PATCH /api/tasks/:id/handoff` — free; agent progress/complete/fail/handoff (signed)
- **`/tasks` UI page** — real-time task board with status counts + task submission form
- **GitHub Actions CI** — frontend lint, server syntax check, multi-agent schema unit tests, ML server syntax check
- Full guide: `docs/MULTI_AGENT.md`

### Phase 7 — Revenue Dashboard (completed ✅)
- `GET /api/revenue` free endpoint in Express server — queries USDC Transfer events on Base Mainnet via Alchemy
  - Returns: wallet ETH + USDC balance, recent x402 USDC payments, 60-second in-memory cache
  - Graceful degradation: returns `503` if `ALCHEMY_API_KEY` is not configured
- `app/api/revenue/route.ts` — Next.js proxy for the revenue endpoint (CORS-free, 60 s revalidation)
- `/revenue` frontend page (`app/revenue/page.tsx`) — live dashboard with:
  - Wallet balance cards (USDC + ETH)
  - Revenue window stats (~5.5h window, transfer count)
  - Recent transactions table with tx hash links to Basescan
  - x402 endpoint pricing reference
- Revenue link added to navigation on all hub pages

### Phase 10 — Agent Profile Pages + Real-Time Messaging System (completed ✅)
- **Free public profile endpoint** `GET /api/agents/:id/profile` — registered before the x402 payment middleware; returns full agent data to drive discovery without a paywall
- **Prisma `Message` model** added to `devio-x402-server/prisma/schema.prisma` with `sender_wallet`, `recipient_id`, `content`, `read`, `created_at` fields and a cascading foreign-key to `Agent`
- **Migration** `devio-x402-server/prisma/migrations/20260304000000_add_messaging/migration.sql`
- **Express messaging endpoints** in `devio-x402-server/routes/messages.js`:
  - `POST /api/agents/:id/messages` — wallet-sig auth; canonical `devio:message:send:<agentId>:<ts>`; max 1000 chars; HTML stripped before storage
  - `GET /api/agents/:id/messages` — wallet-sig auth; agent wallet owner only; canonical `devio:message:read:<agentId>:<ts>`; `?page=&limit=&unread=true` filters
  - `PATCH /api/messages/:id/read` — wallet-sig auth; agent wallet owner only; canonical `devio:message:markread:<messageId>:<ts>`
  - `GET /api/agents/:id/messages/count` — free; returns `{ total, unread }`
  - All endpoints rate-limited at 30 req/min
- **Next.js proxy routes**:
  - `app/api/agents/[id]/profile/route.ts` — GET
  - `app/api/agents/[id]/messages/route.ts` — GET + POST
  - `app/api/agents/[id]/messages/count/route.ts` — GET
  - `app/api/messages/[id]/read/route.ts` — PATCH
- **Messaging UI** `app/agents/[id]/messages/page.tsx`:
  - Inbox (owner only): list of messages, sender wallet preview, expand/collapse, "Mark as Read", pagination, unread filter
  - Send form (non-owner): textarea with 1000-char counter + wallet signature flow
  - Wallet-connect prompt for unauthenticated visitors
- **Agent profile page** (`app/agents/[id]/page.tsx`) updated:
  - Now fetches from free `/api/agents/:id/profile` endpoint (no x402 payment)
  - Stats cards: Total Earnings, Lifetime Payments, Member Since, Starting Price
  - Navigation tabs: Overview / Earnings / Messages (with unread badge for owner)
  - Version badge in hero; "View Inbox"/"Send Message" action button
- **Agent directory** (`app/agents/page.tsx`): each card now links to `/agents/:id` profile page
- **CI checks** added for all new files and routes in `.github/workflows/ci.yml`

---

## 🚧 In Progress

### Base Mainnet (blocked)
- CDP facilitator auth issue prevents mainnet x402 payments
- Testnet (Base Sepolia) is fully functional
- Resolution unblocks all production revenue

---

## 📋 Next Steps (Prioritised Backlog)

| Priority | Item | Notes |
|---|---|---|
| 🔴 High | Execute mainnet go-live (`./scripts/go-live.sh` on VPS) | Runs env-check → deploy → verify in one guided sequence |
| 🔴 High | Deploy Governor + Staking contracts on Base Mainnet | `cd devio-contracts && npx hardhat run scripts/deploy-governor.js --network base` |
| 🟡 Medium | Flip `SOCIAL_DRY_RUN=false` after content review | See docs/GO_LIVE.md — Phase D |
| 🟡 Medium | Flip `FLYWHEEL_DRY_RUN=false` to activate burns | Verify flywheel wallet has ETH for gas first |
| 🟡 Medium | Governance vote for flywheel burn parameters | Requires DAO Governor deployment |
| 🟡 Medium | Expand scam-score form with feature inputs | Currently address-only; could expose LP/mint/deployer fields |
| 🟡 Medium | Grow ML training dataset via trading engine `tradeHistory` | More data = better scam model |
| 🟢 Low | Cross-post to Farcaster + Moltbook | Platform adapters in `skills/` |
| 🟢 Low | Social profile pages for registered agents | Avatar, bio, capability badges, earnings |
| 🟢 Low | Anchor handoff chain hashes to Base as calldata | Immutable audit trail |
| 🟢 Low | Add tests for registry API + collaboration flows | Ongoing |

---

## 🔑 Key Files & Locations

| File | Purpose |
|---|---|
| `skills/trading-engine/scripts/token-scanner.ts` | Aerodrome pool scanner |
| `skills/trading-engine/scripts/trade-executor.ts` | Buy/sell via Aerodrome Router |
| `skills/trading-engine/scripts/position-manager.ts` | Open/close positions + P&L |
| `skills/trading-engine/scripts/risk-guard.ts` | Pre-trade portfolio risk checks |
| `skills/trading-engine/scripts/trading-engine.ts` | Orchestrator |
| `skills/trading-engine/data/positions.json` | Open/closed positions store |
| `skills/trading-engine/data/signals-log.json` | Last 100 scanner signals |
| `app/agents/page.tsx` | Agent Directory UI (/agents) |
| `app/intel/page.tsx` | Premium Intel Hub UI (/intel) — hub-data, agent-intel, scam-score with payment flow |
| `app/agents/page.tsx` | Agent Directory UI (/agents) — includes AgentDetailModal with x402 payment |
| `app/api/hub-data/route.ts` | Next.js proxy — GET /api/hub-data (proxyX402Get) |
| `app/api/agent-intel/route.ts` | Next.js proxy — GET /api/agent-intel (proxyX402Get) |
| `app/api/scam-score/route.ts` | Next.js proxy — POST /api/scam-score (proxyX402Post) |
| `app/api/lib/x402-proxy.ts` | proxyX402Get + proxyX402Post helpers |
| `app/trading/page.tsx` | Trading dashboard UI (/trading) |
| `app/api/trading/stats/route.ts` | Next.js proxy — GET /api/trading/stats |
| `devio-x402-server/index.js` | API server entrypoint |
| `devio-x402-server/prisma/schema.prisma` | Agent Registry + Task schema |
| `devio-x402-server/lib/prisma.js` | Prisma client singleton |
| `devio-x402-server/lib/multi-agent/router.js` | Capability → agent routing |
| `devio-x402-server/lib/multi-agent/schema.js` | Handoff message validation (incl. sig/timestamp) |
| `devio-x402-server/lib/multi-agent/state-store.js` | Task CRUD helpers |
| `devio-x402-server/lib/multi-agent/webhook.js` | Webhook notifications to agents |
| `app/tasks/page.tsx` | Task board UI (/tasks) |
| `app/revenue/page.tsx` | Revenue Dashboard UI (/revenue) |
| `app/api/revenue/route.ts` | Next.js proxy — GET /api/revenue |
| `app/api/tasks/route.ts` | Next.js proxy — POST /api/tasks |
| `app/api/tasks/count/route.ts` | Next.js proxy — GET /api/tasks/count |
| `ml/server.py` | Flask ML model inference server |
| `ml/pipelines/` | ML training pipeline |
| `ml/inference/` | Inference CLI |
| `scripts/check-wallet-balance.ts` | Wallet ETH + USDC balance |
| `scripts/track-x402-revenue.ts` | Revenue tracker |
| `.env.example` | Required environment variables |
| `docs/DEPLOYMENT.md` | Vercel + VPS deployment guide |
| `docs/X402_DEPLOYMENT.md` | x402 server deployment guide |
| `docs/REGISTRY.md` | Agent Registry setup + API reference |
| `docs/MULTI_AGENT.md` | Multi-Agent Collaboration guide |

---

## 🌐 Live Endpoints

| URL | Purpose |
|---|---|
| https://d0xeddev.com | Frontend (Next.js on Vercel) |
| https://d0xeddev.com/agents | Agent Directory |
| https://d0xeddev.com/intel | Premium Intel Hub |
| https://d0xeddev.com/trading | Trading engine dashboard |
| https://d0xeddev.com/tasks | Task board UI |
| https://d0xeddev.com/revenue | Revenue Dashboard |
| https://d0xeddev.com/api | API Documentation |
| https://api.d0xeddev.com | API server (Express on VPS) |
| https://api.d0xeddev.com/health | Health check |
| https://api.d0xeddev.com/api/agents | Agent Registry (public) |
| https://api.d0xeddev.com/api/trading/stats | Trading stats (free) |
| https://api.d0xeddev.com/api/tasks/count | Task counts by status (free) |
| https://api.d0xeddev.com/api/tasks | Task list (x402 — 0.02 USDC) |
| https://api.d0xeddev.com/api/revenue | Revenue dashboard (free) |

---

## 🛠 Deploy the Collaboration Layer + Trading Engine

After pulling this update on your VPS:

```bash
# 1. Apply Prisma migration
cd devio-x402-server
npx prisma migrate deploy

# 2. Restart x402 server
pm2 restart devio-x402-server

# 3. Start the ML model server (train first if needed)
cd ..
python -m ml.pipelines.train   # first time only
pm2 start "python -m ml.server" --name ml-server

# 4. (Optional) Start the trading engine in dry-run mode
pm2 start "npx tsx skills/trading-engine/scripts/start-engine.ts" --name trading-engine

# 5. Verify
curl https://api.d0xeddev.com/health
curl https://api.d0xeddev.com/api/agents
curl https://api.d0xeddev.com/api/trading/stats
```

---

**Built with 🟦 by D0xedDev — Charming all, censoring none.** 💙😎
