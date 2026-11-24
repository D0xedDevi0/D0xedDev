#!/usr/bin/env bash
# ============================================================================
# PM2-ERA - DO NOT RELY ON THIS. It drives `pm2` (start/reload/logs), which is not
# installed any more: production is Docker Compose under systemd, and deploys are
# automatic. Reference only. Current runbooks: docs/GO_LIVE.md + docs/DEPLOY.md.
# ============================================================================
# ═══════════════════════════════════════════════════════════
# D0xedDev Agent Hub — Mainnet Go-Live Orchestrator
# ═══════════════════════════════════════════════════════════
#
# Usage: ./scripts/go-live.sh
#
# This script walks you through the complete mainnet activation sequence:
#   Phase A: Pre-flight checks (env-check.sh)
#   Phase B: Deploy all code (deploy.sh)
#   Phase C: Verify mainnet (verify-mainnet.sh)
#   Phase D: Activate live features (dry-run flags)
#   Phase E: Post-activation health check
#
# Each phase requires manual confirmation before proceeding.
# Logs to logs/go-live-YYYYMMDD-HHMMSS.log

set -euo pipefail

# ── Colours ──────────────────────────────────────────────
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Colour

# ── Helpers ───────────────────────────────────────────────
info()    { echo -e "${CYAN}[INFO]${NC}  $*"; }
success() { echo -e "${GREEN}[OK]${NC}    $*"; }
warn()    { echo -e "${YELLOW}[WARN]${NC}  $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*" >&2; }
step()    { echo -e "\n${BOLD}${CYAN}▶ $*${NC}"; }

# ── Paths ─────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

# ── Logging ───────────────────────────────────────────────
mkdir -p logs
LOG_FILE="logs/go-live-$(date +%Y%m%d-%H%M%S).log"
exec > >(tee -a "$LOG_FILE") 2>&1

echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║  D0xedDev Agent Hub — Mainnet Go-Live        ║${NC}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════════╝${NC}"
echo "  Started: $(date)"
echo "  Log:     $LOG_FILE"
echo ""
warn "This script orchestrates the FULL mainnet activation sequence."
warn "Each phase requires manual confirmation before proceeding."
echo ""

# ── Phase result tracking ─────────────────────────────────
PHASE_A_STATUS="⚪ not run"
PHASE_B_STATUS="⚪ not run"
PHASE_C_STATUS="⚪ not run"
PHASE_D_STATUS="⚪ not run"
PHASE_E_STATUS="⚪ not run"
PHASE_C_WARNINGS=()

# ── Confirmation helper ───────────────────────────────────
confirm() {
  local prompt="$1"
  echo ""
  echo -e "${BOLD}${YELLOW}❓ $prompt${NC}"
  echo -n "   Proceed? [y/N] "
  read -r answer </dev/tty
  [[ "$answer" =~ ^[Yy]$ ]]
}

# ══════════════════════════════════════════════════════════
# Phase A — Pre-flight checks
# ══════════════════════════════════════════════════════════
step "Phase A: Pre-flight checks"
info "This runs env-check.sh to validate your .env configuration."
info "The deploy will be aborted if any required variable is missing."

if ! confirm "Run Phase A — env-check.sh?"; then
  warn "Phase A skipped by user."
  PHASE_A_STATUS="⚪ skipped"
else
  if bash "$SCRIPT_DIR/env-check.sh"; then
    success "Phase A complete — .env is valid"
    PHASE_A_STATUS="✅ passed"
  else
    error "Phase A FAILED — env-check.sh reported errors"
    PHASE_A_STATUS="❌ failed"
    echo ""
    echo -e "${RED}${BOLD}Aborting go-live: fix .env issues before continuing.${NC}"
    echo "  See docs/GO_LIVE.md — Phase A for guidance."
    exit 1
  fi
fi

# ══════════════════════════════════════════════════════════
# Phase B — Deploy all code
# ══════════════════════════════════════════════════════════
step "Phase B: Deploy all code"
info "This runs deploy.sh — git pull, npm ci, Prisma migrations, PM2 reload."
warn "Ensure all code is merged to main before continuing."

if ! confirm "Run Phase B — deploy.sh?"; then
  warn "Phase B skipped by user."
  PHASE_B_STATUS="⚪ skipped"
else
  if bash "$SCRIPT_DIR/deploy.sh"; then
    success "Phase B complete — deployment succeeded"
    PHASE_B_STATUS="✅ passed"
  else
    error "Phase B FAILED — deploy.sh reported errors"
    PHASE_B_STATUS="❌ failed"
    echo ""
    echo -e "${RED}${BOLD}Aborting go-live: deployment failed. Check log for details.${NC}"
    echo "  Log: $LOG_FILE"
    echo "  See docs/GO_LIVE.md — Phase B for rollback steps."
    exit 1
  fi
fi

# ══════════════════════════════════════════════════════════
# Phase C — Verify mainnet
# ══════════════════════════════════════════════════════════
step "Phase C: Verify mainnet"
info "This runs verify-mainnet.sh — health checks, endpoint tests, x402 payment flow."
info "Warnings are flagged but do not abort the go-live sequence."

if ! confirm "Run Phase C — verify-mainnet.sh?"; then
  warn "Phase C skipped by user."
  PHASE_C_STATUS="⚪ skipped"
else
  if bash "$SCRIPT_DIR/verify-mainnet.sh"; then
    success "Phase C complete — mainnet verification passed"
    PHASE_C_STATUS="✅ passed"
  else
    warn "Phase C completed with warnings or errors"
    PHASE_C_STATUS="⚠️  warnings"
    PHASE_C_WARNINGS+=("verify-mainnet.sh exited non-zero — review output above")
    echo ""
    warn "Mainnet verification reported issues. Review the output above before continuing."
    if ! confirm "Continue despite Phase C warnings?"; then
      error "Go-live aborted by user after Phase C warnings."
      echo "  Log: $LOG_FILE"
      exit 1
    fi
  fi
fi

# ══════════════════════════════════════════════════════════
# Phase D — Activate live features
# ══════════════════════════════════════════════════════════
step "Phase D: Activate live features (dry-run flags)"
echo ""
echo -e "${BOLD}This phase is MANUAL — the script will NOT auto-flip any flags.${NC}"
echo ""
echo -e "${CYAN}────────────────────────────────────────────────────────────${NC}"
echo -e "${BOLD}  Social Engine — SOCIAL_DRY_RUN${NC}"
echo -e "${CYAN}────────────────────────────────────────────────────────────${NC}"
echo "  1. Review generated content quality in your dry-run logs:"
echo "     pm2 logs social-scheduler --lines 50"
echo "  2. When satisfied, edit .env and set:"
echo -e "     ${GREEN}SOCIAL_DRY_RUN=false${NC}"
echo "  3. Restart the scheduler:"
echo "     pm2 restart social-scheduler"
echo "  4. Monitor the first 5 posts manually."
echo ""
echo -e "${CYAN}────────────────────────────────────────────────────────────${NC}"
echo -e "${BOLD}  Deflationary Flywheel — FLYWHEEL_DRY_RUN${NC}"
echo -e "${CYAN}────────────────────────────────────────────────────────────${NC}"
echo "  1. Verify DevioFlywheel.sol contract address is set in .env:"
echo "     grep FLYWHEEL_CONTRACT_ADDRESS .env"
echo "  2. Verify FLYWHEEL_WALLET_PRIVATE_KEY has ETH for gas."
echo -e "  3. ${RED}${BOLD}WARNING:${NC} This enables live on-chain token burns. Irreversible."
echo "  4. When ready, edit .env and set:"
echo -e "     ${GREEN}FLYWHEEL_DRY_RUN=false${NC}"
echo "  5. Restart the server:"
echo "     pm2 restart devio-x402-server"
echo "  6. Monitor the first burn tx on Basescan."
echo ""
echo -e "${CYAN}────────────────────────────────────────────────────────────${NC}"
echo -e "${BOLD}  Governance & Staking Contracts${NC}"
echo -e "${CYAN}────────────────────────────────────────────────────────────${NC}"
echo "  1. Deploy DevioGovernor:"
echo "     cd devio-contracts && npx hardhat run scripts/deploy-governor.js --network base"
echo "  2. Deploy DevioStaking:"
echo "     cd devio-contracts && npx hardhat run scripts/deploy-staking.js --network base"
echo "  3. Set in .env:"
echo "     DEVIO_GOVERNOR_ADDRESS=<deployed-address>"
echo "     DEVIO_STAKING_ADDRESS=<deployed-address>"
echo "  4. Restart server: pm2 restart devio-x402-server"
echo ""
echo -e "  See ${BOLD}docs/GO_LIVE.md — Phase D${NC} for detailed steps."
echo ""

if confirm "Acknowledge Phase D instructions and mark as reviewed?"; then
  PHASE_D_STATUS="✅ reviewed"
  success "Phase D instructions reviewed"
else
  PHASE_D_STATUS="⚪ skipped"
  warn "Phase D skipped — remember to activate live features manually."
fi

# ══════════════════════════════════════════════════════════
# Phase E — Post-activation health check
# ══════════════════════════════════════════════════════════
step "Phase E: Post-activation health check"

if ! confirm "Run Phase E — final health check?"; then
  warn "Phase E skipped by user."
  PHASE_E_STATUS="⚪ skipped"
else
  E_ERRORS=()

  info "Checking x402 server health (port 4020)..."
  if curl -sf --max-time 10 http://localhost:4020/health > /dev/null 2>&1; then
    success "x402 server is healthy ✓"
  else
    warn "x402 server not responding on port 4020"
    E_ERRORS+=("x402 server health check failed (port 4020)")
  fi

  info "Checking ML inference server health (port 5050)..."
  if curl -sf --max-time 10 http://localhost:5050/health > /dev/null 2>&1; then
    success "ML inference server is healthy ✓"
  else
    warn "ML inference server not responding on port 5050"
    E_ERRORS+=("ML inference server not responding (port 5050)")
  fi

  info "PM2 process list:"
  pm2 list 2>/dev/null || warn "Could not list PM2 processes"

  if [[ ${#E_ERRORS[@]} -eq 0 ]]; then
    success "Phase E complete — all services healthy"
    PHASE_E_STATUS="✅ passed"
  else
    PHASE_E_STATUS="⚠️  warnings"
    for err in "${E_ERRORS[@]}"; do
      warn "$err"
    done
  fi
fi

# ══════════════════════════════════════════════════════════
# Final Summary
# ══════════════════════════════════════════════════════════
echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║          Go-Live Summary                     ║${NC}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════════╝${NC}"
echo "  Finished: $(date)"
echo "  Log:      $LOG_FILE"
echo ""
echo -e "  Phase A (Pre-flight):      $PHASE_A_STATUS"
echo -e "  Phase B (Deploy):          $PHASE_B_STATUS"
echo -e "  Phase C (Verify mainnet):  $PHASE_C_STATUS"
echo -e "  Phase D (Live features):   $PHASE_D_STATUS"
echo -e "  Phase E (Health check):    $PHASE_E_STATUS"
echo ""

# Determine overall exit code
FAILED=false
for status in "$PHASE_A_STATUS" "$PHASE_B_STATUS" "$PHASE_C_STATUS" "$PHASE_D_STATUS" "$PHASE_E_STATUS"; do
  if [[ "$status" == *"failed"* ]]; then
    FAILED=true
    break
  fi
done

if [[ "$FAILED" == "true" ]]; then
  echo -e "  ${RED}${BOLD}❌ Go-live completed with failures — review log${NC}"
  echo "  See docs/GO_LIVE.md — Rollback Procedure if needed."
  exit 1
else
  echo -e "  ${GREEN}${BOLD}✅ Go-live sequence complete${NC}"
  echo ""
  echo -e "  ${CYAN}Next: activate live features (Phase D) if not done.${NC}"
  echo -e "  ${CYAN}Docs: docs/GO_LIVE.md${NC}"
fi
echo ""
