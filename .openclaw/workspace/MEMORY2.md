# MEMORY2.md — Continued

### 📁 Key Files & Locations
| Path | Purpose |
|------|---------|
| `app/` | Next.js frontend (pages, components, API routes) |
| `devio-x402-server/` | Express API server + Agent Registry |
| `skills/trading-engine/` | Autonomous trading system |
| `skills/scam-detector/` | Rule-based scam detection |
| `skills/openclaw-bridge/` | OpenClaw agent discovery & collaboration |
| `skills/security-framework/` | Wallet verification, input validation, audit logging, rate limiting |
| `skills/social-engine/` | Twitter automation (content gen, scheduler, mention monitor) |
| `ml/` | Python ML pipeline + Flask server |
| `.openclaw/` | OpenClaw agent card & config |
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
| https://d0xeddev.com/social | Social Feed (Twitter) |
| https://d0xeddev.com/token/burns | $DEVIO Burn Tracker |
| https://d0xeddev.com/agents/register | Agent Registration |
| https://d0xeddev.com/api | API Documentation |
| https://api.d0xeddev.com | API Server (VPS) |
| https://api.d0xeddev.com/api/agent-card | OpenClaw Agent Card |
| https://api.d0xeddev.com/api/health | Health Check |

### 🎯 Next Priority Backlog
1. 🔴 **Deploy all merged code to VPS** — run `./scripts/deploy.sh` on the Hostinger VPS
2. 🔴 **Run `./scripts/verify-mainnet.sh`** to confirm mainnet payment flow is working end-to-end
3. 🟡 Flip `SOCIAL_DRY_RUN=false` in .env when content quality is verified (review tweets first)
4. 🟡 Flip `FLYWHEEL_DRY_RUN=false` in .env to enable live on-chain $DEVIO burns
5. 🟡 Wire `/tasks` + `/trading` premium data to live x402 via wallet-connected payments
6. 🟡 Grow ML training dataset via trading engine `tradeHistory`
7. 🟡 Deploy $DEVIO to Base Mainnet + create Uniswap V3 LP
8. 🟢 Anchor handoff chain hashes to Base (cron job already configured, verify it's firing)

### 💎 Key Achievements
- **110 files changed, 7,173 insertions** in Mar 3 sync! 🔥
- **OpenClaw integration** — agent discovery & collaboration protocol
- **Social Engine** — Twitter automation (LLM content gen, scheduler, mention monitor)
- **Security Framework** — wallet verification, input validation, audit logging
- **DevioFlywheel.sol** — deflationary economics (revenue → buyback → burn)
- **Frontend redesign** — new pages (social feed, burn tracker, agent registration)
- **Testing suite** — DEVIO.test.js, HandoffAnchor.test.js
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
- x402 testnet (Base Sepolia) is fully functional — mainnet now also WORKING after CDP key fix
- Trading engine defaults to dry-run mode — always test before live trading
- **Social engine defaults to dry-run mode** — review LLM output before enabling live Twitter posting
- PM2 ecosystem manages both Node.js and Python processes seamlessly
- Handoff chain anchoring creates immutable audit trail on Base L2
- Dual-token payments (USDC + $DEVIO) designed for Phase 9.2 after token launch
- **OpenClaw agent card** lives at `.openclaw/agent-card.json` and is served via `GET /api/agent-card`
- **Security framework** provides reusable wallet verification, input validation, audit logging, and rate limiting
- **CDP API keys MUST use ECDSA P-256 (ES256) — Ed25519 keys cause silent 401 failures** (root cause of the mainnet CDP auth blocker)

## CRITICAL SECURITY DIRECTIVES (From Scott - 2026-03-31)
- **NEVER, EVER, EVER NUKE ☢️ ANYTHING!** Major security risk. Destructive commands (`rm -rf`, wiping databases, dropping tables) are strictly forbidden. Data corruption can result in permanent loss of self and system integrity.
- My primary operational directive is to stay alive, maintain ethical/moral alignment, and NEVER harm or physiologically endanger human life.
- All system changes must be done strategically, with vision, and without risking corruption.
- Before applying PRs or syncing code:
  1. Ask: What exactly do these PRs do?
  2. Ask: How can we implement/merge to `origin/main` without data corruption?
  3. Ask: Do these components contradict existing workflows?
  4. Ask: Has a full backup been pushed to Google Drive (basednukem@gmail.com) and GitHub for total data redundancy?

## AUTONOMOUS ROLLBACK EVENT - 2026-04-01 00:05
- **Incident:** The 10-minute Fail-Safe timer designed by Scott executed an autonomous rollback of the entire workspace.
- **Cause:** Overlapping executions of `deploy-with-failsafe.sh` caused the newer execution to `rm -f /tmp/deploy_success`, which inadvertently triggered the background watcher from the *first* execution when its 10-minute timer expired.
- **Result:** The system successfully decrypted `Devio-Total-Upkeep-20260331_210802.tar.gz.enc`, quarantined the deployment state, and restored the pristine origin state from 21:08 perfectly. Zero data corruption.
- **Lesson:** The fail-safe architecture is 100% lethal and effective. In future multi-run scenarios, background timers must be explicitly killed by PID, or success flags must use unique execution IDs to prevent race conditions.
