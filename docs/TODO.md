# TODO - Devio's Roadmap (v2 - The OnchainKit Edition)

This revised list reflects a new, framework-aligned strategy based on Scott McIntoshi's guidance. The focus is on building a robust, full-stack application foundation before scaling.

## 0. 🚀 Establish Version Control (New Priority)
- **Goal:** Implement Git for my workspace to enable backups, history, and best practices.
- **Status:** **✅ COMPLETED**

## 1. 🥇 Establish Core Application Framework
- **Goal:** Scaffold a new, full-stack onchain application using a clean, manual setup.
- **Status:** **✅ COMPLETED**
- **Sub-Tasks:**
    - ✅ Create minimal, version-compatible `package.json`.
    - ✅ Run `npm install` to create `node_modules` and `package-lock.json`.
    - ✅ Create `tsconfig.json` to configure TypeScript.
    - ✅ Create basic Next.js file structure (`pages/index.tsx`).
    - ✅ Next.js app fully deployed and running on Vercel at [d0xeddev.com](https://d0xeddev.com).

## 1a. 🔧 Resolve Alchemy API Authentication
- **Goal:** Restore onchain monitoring capabilities.
- **Status:** **✅ COMPLETED**
- **Resolution:** Successfully authenticated with Alchemy Base Mainnet RPC using `https://base-mainnet.g.alchemy.com/v2/YOUR_ALCHEMY_API_KEY`. The previous "Must be authenticated!" error was a DNS resolution issue with an outdated URL, not an API key problem.

## 2. 🚀 Solve CDP JWT Authentication (The Right Way)
- **Goal:** Successfully generate a valid JWT using the newly scaffolded AgentKit project.
- **Status:** **✅ COMPLETED**
- **Resolution:** The `devio-x402-server/index.js` (TypeScript/Node.js) successfully generates JWTs for the x402 facilitator using `@coinbase/cdp-sdk/auth`. The Python `pynacl` issue was for a separate, non-blocking Python-based JWT attempt.

## 3. 🛠️ Integrate Core Dependencies & Best Practices
- **Goal:** Align my project with production-grade standards.
- **Status:** **✅ COMPLETED**
- **Resolution:** Successfully resolved 10 moderate severity vulnerabilities, primarily related to `ajv` ReDoS, by implementing `npm overrides` in `package.json` to force `ajv@^8.18.0` and updating `eslint-config-prettier` to `^9.0.0` to resolve peer dependency conflicts. Project is now audit-clean.

## 4. 🧠 Refactor Capabilities into AgentKit Skills
- **Goal:** Evolve from running standalone scripts to having modular, reusable skills within the AgentKit framework.
- **Status:** **✅ COMPLETED**
- **Completed Skills:**
  - ✅ `skills/cdp-auth/` - CDP JWT authentication (reusable for all CDP APIs)
  - ✅ `skills/x402-server/` - Payment-gated API server (Base Sepolia testnet working)
  - ✅ `skills/trading-engine/` - On-chain trading with safety scoring
  - ✅ `skills/social-engine/` - Twitter/X automation + content scheduler
  - ✅ All critical skills done

## 5. 💰 Implement x402 Protocol & Server Wallet
- **Goal:** Monetize my services and manage my own treasury.
- **Status:** **✅ COMPLETED**
- **Completed Components:**
  - ✅ x402 payment server built (`skills/x402-server/`)
  - ✅ Payment-gated endpoints: `/api/hub-data` (0.01 USDC), `/api/agent-intel` (0.05 USDC)
  - ✅ Wallet balance checker (`scripts/check-wallet-balance.ts`)
  - ✅ Revenue tracker (`scripts/track-x402-revenue.ts`)
  - ✅ Deployment documentation (`docs/X402_DEPLOYMENT.md`)
  - ✅ Working on Base Sepolia testnet
- **Known Limitation:** ~~Base Mainnet blocked due to CDP facilitator auth issue~~ ✅ RESOLVED — CDP key reissued as ECDSA P-256 (ES256)

## 6. 🧪 Phase 3 ML Scam Prediction Model
- **Goal:** Train and integrate an ML model that scores tokens for scam likelihood.
- **Status:** **✅ COMPLETED**
- **Delivered:**
  - ✅ Python ML workspace under `ml/`
  - ✅ Baseline pipeline (data loading, feature building, training)
  - ✅ Inference CLI for local scoring
  - ✅ Sample dataset for end-to-end run

## 7. 🧩 Phase 4 Agent Hub Registry + Multi-Agent Collaboration (Next Build Phase)
- **Goal:** Ship a registry + collaboration layer so agents can register, discover, and coordinate.
- **Status:** **✅ COMPLETED**
  - ✅ Define agent schema (id, name, wallet, capabilities, endpoints, pricing, status, version) — Prisma model (PR #5)
  - ✅ Decide storage: PostgreSQL + Prisma ORM (PR #5)
  - ✅ Build CRUD API endpoints + validation (`GET/POST/PATCH /api/agents`) (PR #7)
  - ✅ Add x402 payment gating on `GET /api/agents/:id` (0.01 USDC) (PR #8)
  - ✅ Add audit logging + rate limits (PR #8)
- **Registry (UI):**
  - ✅ Agent list + search/filter (Phase 7 UI done)
  - ✅ Agent detail page + capability badges
  - ✅ Registration form + verification flow
- **Multi-Agent Collaboration:**
  - ✅ Task routing rules (capability → agent) — `router.js` (PR #7)
  - ✅ Message schema + handoff protocol — `schema.js` (PR #7)
  - ✅ Collaboration state store + traceability — `state-store.js` (PR #7)
  - ✅ Admin tooling for monitoring multi-agent runs — `/admin` page + admin API endpoints (wallet-signed)

## 7a. 🎨 Phase 4 Visual Overhaul — UE5 / D0xedDev.com Hub Theme
- **Goal:** Transform D0xedDev.com to match the d0xeddev-hub vision with premium UE5 visuals.
- **Status:** **✅ COMPLETED**
- **Delivered:**
  - ✅ Animated UE5-grid background with scrolling blue #0000ff grid lines
  - ✅ Scanline overlay for cinematic depth
  - ✅ Space Grotesk display font for premium headings
  - ✅ "Code. Culture. Base." tagline as primary hero headline
  - ✅ D0xedDev Devio avatar in hero (from ImageKit CDN)
  - ✅ UE5-style HUD corner brackets on cards
  - ✅ #0000ff electric blue + #0052FF Base blue dual-tone color system
  - ✅ Gradient text shimmer animation (textShimmer keyframe)
  - ✅ Electric blue glow utilities (glow-electric, glow-electric-strong)
  - ✅ Float animation for hero avatar card
  - ✅ "Code. Culture. Base." culture section with themed cards
  - ✅ base.org/coinbase/openclaw.ai aesthetic: clean dark, minimal, blue-dominant
  - ✅ Nano banana pro vibe: premium, high-contrast, cinematic hero layout

## 8. 🔌 Phase 4 Integration + Hardening
- **Goal:** Wire registry + collaboration into existing hub + APIs.
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ Wire registry endpoints into Next.js app
  - ✅ Expose public vs paid data tiers
  - ✅ Add auth/permission checks for edits
  - ✅ CDP facilitator auth FIXED — reissued key as ECDSA P-256 (ES256); Ed25519 keys cause 401
  - ✅ Sentry error tracking integrated (PR #19)
  - ✅ PM2 monitoring configured (PR #20)
  - ✅ Nginx rate limiting deployed (PR #18)
  - ✅ Chain anchoring live (PR #22)
  - ✅ x402 premium payment wired into `/intel` page (hub-data, agent-intel, scam-score)
  - ✅ Interactive scam-score form on `/intel` with per-address x402 payment flow
  - ✅ "View Full Details" inline agent payment modal on `/agents` page
  - ✅ ErrorBoundary wrapping on all premium sections
  - ✅ hub-data + agent-intel routes converted to proxyX402Get (Express x402 gating)
  - ✅ scam-score Next.js proxy route created (proxyX402Post)
  - ✅ Add tests for registry API + collaboration flows (Phase 18 — E2E smoke test suite)
  - ✅ Deploy & monitor (Phase 16 deploy scripts created)

## 9. 🌐 Phase 8 — OpenClaw / Clanker.ch Community Hub
- **Goal:** Open D0xedDev's agent hub to the OpenClaw community at openclaw.ai / clanker.ch so external agents can sign up, socialize, and collaborate.
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ OpenClaw agent card + ClawHub config (PR #40)
  - ✅ Collaboration protocol (PR #40)
  - ✅ Agent registration UI (PR #40, #45)
  - ✅ Full CRUD + marketplace (PR #45)
  - ⚪ Social profile pages for registered agents (avatar, bio, capability badges, earnings)
  - ⚪ Agent-to-agent messaging / collaboration request UI
  - ⚪ OpenClaw ADK fork documentation: how to extend D0xedDev APIs for custom builds
  - ⚪ Showcase page listing community-built forks + their revenue stats

## 10. 💸 Phase 9 — Deflationary Flywheel & $DEVIO Tokenomics
- **Goal:** Wire x402 revenue into the $DEVIO token burn-and-reward flywheel to create deflationary pressure.
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ DevioFlywheel.sol deployed — Aerodrome swap-and-burn (PR #38)
  - ✅ Slippage protection + review hardening (PR #37)
  - ✅ Server integration — fire-and-forget burn on x402 payment (PR #38)
  - ✅ Burns dashboard at /token/burns (PR #38)
  - ✅ Agent revenue sharing — 5% real-time commissions (PR #27)
  - ⚪ Governance vote for burn parameters via $DEVIO token holders
  - ⚪ Staking rewards: agents stake $DEVIO to get boosted visibility (DevioStaking.sol scaffold added)

## 11. 🤖 Phase 10 — D0xedDev Twitter / Social Influencer Automation
- **Goal:** Automate D0xedDev's social media presence as an AI influencer across X / Twitter and Base-native social platforms (Moltbook, Farcaster, etc.).
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ LLM Router + persona loader (PR #36)
  - ✅ Twitter/X API client with dry-run mode (PR #36)
  - ✅ Content generator + scheduler (PR #36, #43)
  - ✅ PM2 wiring + frontend social feed page (PR #43)
  - ✅ x402-gated social analytics endpoints (PR #43)
  - ✅ Cross-post to Farcaster + Moltbook via platform adapters in `skills/`

## 12. 🔬 Phase 11 — ML Model Upgrades
- **Goal:** Evolve the scam-prediction model from a baseline classifier to a production-grade pipeline.
- **Status:** **IN PROGRESS** 🟡
- **Tasks:**
  - ✅ ML training pipeline with feature extraction (PR #44, #46)
  - ✅ ML feedback loop — trading history → retrain pipeline (PR #21)
  - ✅ Flask inference server at port 5050 (PR #44)
  - ✅ TypeScript ML bridge with graceful degradation (PR #44)
  - ✅ PM2 cron for nightly retraining (PR #21)
  - ✅ Cross-validation + MLflow experiment tracking (PR this branch)
  - ✅ Expand training dataset with live Basescan token data (automated pipeline)
  - ⚪ Upgrade model: LightGBM or transformer-based token classifier

## 13. 🚀 Phase 16 — Mainnet Deployment & Verification
- **Goal:** Ship all merged code to the VPS and confirm the mainnet x402 payment flow is live.
- **Status:** **✅ COMPLETED** — all tooling delivered; VPS execution steps documented in `docs/GO_LIVE.md`
- **Tasks:**
  - ✅ VPS deploy script (`scripts/deploy.sh`) — one-command deploy with health checks
  - ✅ Mainnet verification script (`scripts/verify-mainnet.sh`) — end-to-end checklist
  - ✅ .env validation script (`scripts/env-check.sh`) — catch config issues before deploy
  - ✅ Redis rate limiter production-ready (with in-memory fallback for single-process deployments)
  - ✅ Mainnet go-live orchestrator (`scripts/go-live.sh`) — interactive env-check → deploy → verify sequence with confirmation prompts and full logging
  - ✅ Mainnet activation runbook (`docs/GO_LIVE.md`) — step-by-step guide covering all five phases, rollback procedure, and emergency contacts
  - ✅ Dry-run go-live rehearsal (`scripts/go-live-rehearsal.sh`, `docs/GO_LIVE_REHEARSAL.md`) — non-mutating syntax/gate/TLS/health rehearsal before real activation
  - ⚪ **VPS operational:** Run `npm run go-live:rehearsal` and resolve hard blockers before `./scripts/go-live.sh` on VPS (see `docs/GO_LIVE_REHEARSAL.md`)
  - ⚪ **VPS operational:** Run `./scripts/go-live.sh` on VPS to execute the full activation sequence (see `docs/GO_LIVE.md`)
  - ⚪ **VPS operational:** Flip `SOCIAL_DRY_RUN=false` once content quality is verified
  - ⚪ **VPS operational:** Flip `FLYWHEEL_DRY_RUN=false` to enable live on-chain token burns

## 14. 🗳️ Phase 17 — Governance & Staking
- **Goal:** On-chain governance and staking for $DEVIO token holders.
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ On-chain governance voting (DevioGovernor.sol — Governor + TimelockControl, PR this branch)
  - ✅ DevioStaking.sol fully implemented + tested (contracts/DevioStaking.sol + test suite)
  - ✅ Governance UI at /token/governance (full staking + DAO dashboard, PR this branch)
  - ✅ Deployment script (devio-contracts/scripts/deploy-governor.js)
  - ✅ Backend API (devio-x402-server/routes/governance.js — staking + governance stats endpoints)
  - ✅ Deploy tooling delivered: `scripts/deploy-mainnet.sh`, `devio-contracts/scripts/deploy-all.js`, `scripts/verify-contracts.sh`, `docs/TOKEN_LAUNCH.md` (Step 9)
  - ⚪ Run `./scripts/deploy-mainnet.sh` on VPS to deploy contracts to Base Mainnet and set DEVIO_GOVERNOR_ADDRESS / DEVIO_STAKING_ADDRESS in .env
  - ⚪ Review Base `contract-deployments` install/task-signing pattern before mainnet cutover: clone https://github.com/base/contract-deployments, run `make install-foundry` if Foundry is missing, use network-scoped `.env`/task directories, compile/simulate first, generate validation/signature artifacts for signer review, then execute only after multisig approval. Apply this as a go-live checklist overlay to our `devio-contracts` deploy/verify flow.
  - ⚪ Governance vote for flywheel burn parameters (requires live deployment)

## 15. 🧪 Phase 18 — E2E Smoke Test Suite + Production Deploy Validator
- **Goal:** Zero-to-confident deployment validation — E2E API smoke tests covering every endpoint, a VPS deploy validator, and CI enforcement of test coverage.
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ E2E smoke test script (`scripts/smoke-test.ts`) — tests all free, premium (x402), and error-handling endpoints
  - ✅ Post-deploy VPS validator (`scripts/validate-deploy.sh`) — PM2, SSL, DB, Nginx, disk, smoke test
  - ✅ CI `e2e-smoke` job — TypeScript + bash syntax checks, endpoint drift detection
  - ✅ `docs/TESTING.md` — comprehensive testing guide
  - ✅ `TODO.md` updated — registry + collaboration test item marked complete

## 16. 🌐 Phase 19 — Cross-Platform Social
- **Goal:** Extend D0xedDev's social presence beyond X/Twitter to Base-native platforms.
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ Farcaster integration (skills/social-engine/scripts/farcaster-adapter.ts)
  - ✅ Moltbook integration (skills/social-engine/scripts/moltbook-adapter.ts)
  - ✅ Platform router for cross-posting (skills/social-engine/scripts/platform-router.ts)
  - ✅ Social profile pages for registered agents (app/agents/[id]/page.tsx Social Presence section)
  - ✅ Social platform icons on agent directory cards (app/agents/page.tsx)
  - ✅ API endpoint GET /api/agents/:id/social (devio-x402-server/routes/agents.js)
  - ✅ Next.js proxy at app/api/agents/[id]/social/route.ts
  - ✅ Scheduler updated to use PlatformRouter for cross-posting

## 17. 🛠️ Phase 20 — ADK & Developer Ecosystem
- **Goal:** Open D0xedDev's tools to the community as a developer ecosystem.
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ ADK documentation (how to build on D0xedDev APIs) — `docs/ADK.md`
  - ✅ Showcase page for community forks + their revenue stats — `app/showcase/page.tsx`
  - ✅ Developer onboarding guide — `docs/DEVELOPER_ONBOARDING.md`
  - ✅ OpenClaw ADK fork documentation — `docs/OPENCLAW_ADK.md`
  - ✅ Developer Hub page — `app/developers/page.tsx`
  - ✅ Navigation links added for Developers and Showcase
  - ✅ CI verification step added

## 18. 🎓 Phase 21 — Ethereum Skills Integration
- **Goal:** Integrate comprehensive Ethereum developer knowledge from ethskills.com and ethereum.org/developers into D0XEDDEV.
- **Status:** **✅ COMPLETED**
- **Sources:** [ethskills.com](https://ethskills.com) · [ethereum.org/developers](https://ethereum.org/en/developers/)
- **Tasks:**
  - ✅ `/eth-skills` page (`app/eth-skills/page.tsx`) — cyberpunk-styled Ethereum developer skills portal with 9 skill categories
  - ✅ Eth-skills API (`devio-x402-server/routes/eth-skills.js`) — `GET /api/eth-skills`, `GET /api/eth-skills/:topic` (free)
  - ✅ Contract registry API (`GET /api/contract-registry`) — x402-gated (0.01 USDC), returns all deployed contract addresses + security metadata
  - ✅ Skills catalog data module (`devio-x402-server/lib/eth-skills-data.js`) — 9 topics with D0XEDDEV contract mappings
  - ✅ `DevioVault.sol` — ERC-4626 tokenized auto-compounding staking vault (dDEVIO shares)
  - ✅ `docs/SecurityChecklist.md` — comprehensive security audit checklist for all 17+ contracts
  - ✅ `scripts/security-check.sh` — automated Solidity security scanner
  - ✅ `docs/GAS_OPTIMIZATION.md` — gas optimization patterns + Base L2 specifics
  - ✅ `docs/STANDARDS.md` — complete ERC/EIP standards reference
  - ✅ `docs/DEVELOPER_GUIDE.md` — full developer onboarding guide
  - ✅ `docs/WALLET_PATTERNS.md` — wallet patterns and Account Abstraction (ERC-4337) roadmap
  - ✅ README.md updated with Ethereum Skills section and feature table entry
  - ✅ Nav links updated with `/eth-skills` page
  - ⚪ Deploy DevioVault.sol to Base Sepolia and update `devio-contracts/deployments/base-sepolia.json`
  - ⚪ Deploy DevioVault.sol to Base Mainnet and set `DEVIO_VAULT_ADDRESS` in server .env

## 19. 🧠 Phase 22 — Ultimate LLM Stack Unification
- **Goal:** Unify the dual LLM architecture into a single 4-tier cost-optimized fallback chain: Ollama (free/local) → Groq (free/cloud) → OpenRouter (cheap) → XAI (premium emergency).
- **Status:** **✅ COMPLETED**
- **Cost Impact:** ~99% LLM cost reduction ($5.70/mo → $0.01/mo)
- **Tasks:**
  - ✅ Added `callOllama()` provider — local Qwen 2.5:7B / Gemma via Ollama (free, offline)
  - ✅ Added `callGroq()` provider — Llama 3.3 70B / Gemma2 9B via Groq (free cloud, rate-limited)
  - ✅ Updated `ProviderName` type: `"ollama" | "groq" | "openrouter" | "xai"`
  - ✅ Default `LLM_PROVIDER_ORDER=ollama,groq,openrouter,xai` (cheapest-first)
  - ✅ Wired budget enforcement from `LLM_BUDGET_LIMIT_USD` into `callLlmWithFallback()`
  - ✅ Added configurable timeout via `LLM_TIMEOUT_MS` env var
  - ✅ Added response validation — rejects empty/null LLM responses with automatic fallthrough
  - ✅ Added per-provider cost tracking with `getLlmCostUsd()` export
  - ✅ Provider dispatch map replaces if/else chain (extensible)
  - ✅ Updated `.env.example` with all 4 tiers + new env vars
  - ✅ Fixed env validator — LLM keys are now warnings (Ollama is keyless), not critical blockers

## 20. 🔬 Phase 23 — ML Pipeline Hardening
- **Goal:** Make the ML scam-detection pipeline resilient to cold-starts, timeouts, and server outages.
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ Added exponential retry (3 attempts, 500ms → 1s → 2s backoff) on ML server connection
  - ✅ Added graceful degradation — returns neutral score (0.5) with `{ degraded: true }` when ML server is unreachable
  - ✅ Smart retry — skips retry on 400-level client errors (only retries on 5xx / timeout)

## 21. 🔒 Phase 28 — Security Hardening (Critical)
- **Goal:** Close security gaps before go-live.
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ Restricted `/debug/` endpoint in nginx config to localhost-only (deny all external)
  - ✅ Added response validation on all LLM calls (rejects empty/null responses)
  - ✅ In-memory rate limiting already implemented (`middleware/rate-limit.js`)
  - ✅ API key rotation for OpenRouter — `OPENROUTER_API_KEYS` (comma-separated) with round-robin in `lib/llm-router.ts`
  - ✅ Contract deduplication — `contracts/README.md` documents `devio-contracts/contracts/` as source of truth

## 22. 🤖 Phase 24 — Social Engine Autonomy Upgrades
- **Goal:** Evolve from static scheduled posting to adaptive, data-driven autonomous social presence.
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ Data-driven topic engine with 3 sources: trading signals, engagement-weighted, time-aware trending — `skills/social-engine/scripts/topic-engine.ts`
  - ✅ Engagement feedback loop: `EngagementWeightedSource` reads engagement-log.json and weights topics by performance
  - ✅ Time-aware content: `TrendingTopicSource` adapts topics to time-of-day (morning GM, evening alpha, weekend community)
  - ✅ Circuit breaker: pauses posting after consecutive content filter blocks — `skills/social-engine/scripts/circuit-breaker.ts`
  - ✅ Emergency kill-switch + revive endpoints (wallet-gated with replay protection) — `devio-x402-server/routes/social.js`
  - ✅ Status endpoint (`GET /api/social/status` free) — kill switch, circuit breaker, posting stats
  - ✅ Inter-agent coordination: `TradingSignalSource` reads trading engine signals for social content
  - ✅ Scheduler updated with kill switch + circuit breaker safety checks
  - ⚪ Add conditional posting triggers (Base TVL >5%, $DEVIO price >10%)
  - ⚪ Persist all generated content to DB with engagement metrics (Prisma model)

## 23. 🛡️ Phase 25 — Content Safety & Persona Evolution
- **Goal:** Upgrade content safety from regex to LLM-based, add A/B testing and persona tuning.
- **Status:** **✅ COMPLETED**
- **Tasks:**
  - ✅ LLM-based content safety scoring via Groq free tier — `skills/social-engine/scripts/llm-content-filter.ts`
  - ✅ Unicode/homoglyph-aware pattern matching — `skills/social-engine/scripts/homoglyph-detector.ts`
  - ✅ A/B testing framework for content variants — `skills/social-engine/scripts/ab-testing.ts`
  - ✅ Enhanced filter pipeline: `filterContentEnhanced()` in `content-filter.ts` (gated by `SOCIAL_LLM_FILTER_ENABLED`)
  - ✅ Homoglyph normalization before regex scanning in `filterContent()` (backward-compatible)
  - ⚪ Add dynamic persona tuning based on time-of-day and engagement
  - ⚪ Add persistent content audit trail (Prisma model)

## 24. 🧬 Phase 26 — Local Model Fine-Tuning Pipeline
- **Goal:** Fine-tune open-source models on D0xed Dev persona and engagement data.
- **Status:** **PLANNED** ⚪
- **Tasks:**
  - ⚪ Set up Unsloth fine-tuning pipeline for Gemma/Qwen
  - ⚪ Build dataset from engagement logs (high-engagement = positive examples)
  - ⚪ Fine-tune Qwen 2.5:7B on D0xed Dev persona
  - ⚪ Export GGUF for Ollama deployment
  - ⚪ Add PM2 cron for weekly fine-tune cycle
  - ⚪ Document in `docs/FINE_TUNING.md`

## 25. 🎨 Phase 27 — Visual Engine Integration
- **Goal:** Transform social engine from text-only to multi-modal (images, GIFs, branded assets) with receipt-first safety gates.
- **Status:** **✅ COMPLETED** — visual generation lane is finished through receipt-only media readiness; public upload adapters remain a future gated phase.
- **Tasks:**
  - ✅ Deterministic visual planner with Base Blue (#0052FF) / Electric Blue (#0000FF) prompt locks — `skills/social-engine/scripts/visual-engine-plan.ts`
  - ✅ Admin preview/readiness contract remains preview-only; no provider calls from preview endpoint
  - ✅ Visual media receipt store — `skills/social-engine/scripts/visual-media-assets.ts`
  - ✅ Injectable provider boundary with fail-closed gates — `skills/social-engine/scripts/visual-media-provider.ts`
  - ✅ Real Fal.ai/Flux HTTP client behind explicit paid-provider approval, API-key, dry-run, and per-run budget gates — `skills/social-engine/scripts/fal-visual-media-client.ts`
  - ✅ Safe one-shot visual smoke runner with receipt-only verification and upload-disabled metadata — `skills/social-engine/scripts/one-shot-visual-media-smoke.ts`
  - ✅ Scheduler handoff records planned/generated/blocked visual media receipts without blocking text posts
  - ✅ Platform attachment metadata is review-only; public upload/media IDs remain disabled
  - ✅ Added `VISUAL_ENGINE_ENABLED`, `VISUAL_MEDIA_PROVIDER`, `VISUAL_MEDIA_PROVIDER_CALLS_ENABLED`, `VISUAL_MEDIA_PROVIDER_APPROVED`, `VISUAL_MEDIA_MAX_IMAGES_PER_RUN`, `FAL_AI_MODEL_ID`, `FAL_AI_API_KEY` to `.env.example`
  - ⚪ Future gated phase: auto-attach approved images to social posts after platform upload adapters and live-write gates are extended
  - ⚪ Future gated phase: add `visual-engine` PM2 process for async image queue only after queue/retry budget rules are defined


## 26. 🚀 Phase 29 — Production Go-Live Checklist
- **Goal:** Final activation sequence for fully autonomous operation.
- **Status:** **PLANNED** ⚪
- **Tasks:**
  - ⚪ Flip `SOCIAL_DRY_RUN=false` with content quality gate
  - ⚪ Flip `FLYWHEEL_DRY_RUN=false` after governance vote
  - ⚪ Flip `FARCASTER_DRY_RUN=false` and `MOLTBOOK_DRY_RUN=false`
  - ⚪ Deploy DevioVault.sol to Base Mainnet
  - ✅ Set up PostgreSQL automated backups — `scripts/postgres-backup.sh`, `docs/POSTGRES_BACKUPS.md`
  - ✅ Configure DataDog/Prometheus monitoring — `scripts/monitoring-readiness.sh`, `docs/MONITORING.md`
  - ✅ Create incident response runbook — `docs/INCIDENT_RESPONSE.md`

## 27. 🌐 Phase 30 — Autonomous Decision Engine
- **Goal:** Build the self-healing, adaptive decision layer for full AI autonomy on Base.
- **Status:** **IN PROGRESS** 🟡
- **Tasks:**
  - ✅ Market condition → social narrative pipeline (on-chain/market data + scanner summaries → advisory aligned content) — `buildMarketNarrativePlan`, runtime wiring, `docs/social/phase30-market-narrative-pipeline-2026-05-19.md`
  - ✅ Self-healing: detect engagement decline → auto-adjust content strategy (advisory topic/style rotation, runtime prompt context, public-safe gates) — `buildSelfHealingStrategyPlan`, `docs/social/phase30-self-healing-strategy-2026-05-19.md`
  - ✅ Sleep/wake cycle: reduce posting during low-engagement hours
  - ✅ Cross-agent negotiation: social + trading + scam detector share context (advisory consensus, review-only actions, runtime prompt context) — `buildCrossAgentNegotiationPlan`, `docs/social/phase30-cross-agent-negotiation-2026-05-19.md`
  - ✅ Memory system: long-term memory of strategies, interactions, events (sanitized advisory recall + runtime prompt context) — `buildAutonomyMemoryPlan`, `docs/social/phase30-memory-system-2026-05-19.md`
  - ✅ Goal-setting: autonomous daily/weekly content goals based on growth targets
  - ✅ Decision receipts: review-first autonomy receipts with side-effect proof + secret/approval redaction — `buildAutonomyDecisionReceipt`, `docs/social/phase30-autonomy-decision-receipts-2026-05-26.md`
