#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# D0xedDev Agent Hub — VPS Deployment Script
# ═══════════════════════════════════════════════════════════
#
# Usage:
#   ./scripts/deploy.sh                   # Full deploy
#   ./scripts/deploy.sh --skip-install    # Skip npm/pip install (faster restarts)
#   ./scripts/deploy.sh --restart-only    # Only restart PM2 processes, no git pull
#
# This script:
#   1. Pulls latest code from main (unless --restart-only)
#   2. Installs/updates dependencies (unless --skip-install or --restart-only)
#   3. Runs Prisma migrations
#   4. Restarts all PM2 processes with zero downtime
#   5. Runs health checks
#   6. Outputs a coloured status summary
#
# Logs everything to logs/deploy-YYYYMMDD-HHMMSS.log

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

# ── Flags ─────────────────────────────────────────────────
SKIP_INSTALL=false
RESTART_ONLY=false

for arg in "$@"; do
  case $arg in
    --skip-install) SKIP_INSTALL=true ;;
    --restart-only) RESTART_ONLY=true ;;
    *) warn "Unknown flag: $arg" ;;
  esac
done

# ── Paths ─────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

# ── Logging ───────────────────────────────────────────────
mkdir -p logs
LOG_FILE="logs/deploy-$(date +%Y%m%d-%H%M%S).log"
# Tee all output to log file while still printing to terminal
exec > >(tee -a "$LOG_FILE") 2>&1

echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║  D0xedDev Agent Hub — VPS Deploy Script  ║${NC}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════╝${NC}"
echo "  Started: $(date)"
echo "  Log:     $LOG_FILE"
echo "  Flags:   SKIP_INSTALL=$SKIP_INSTALL  RESTART_ONLY=$RESTART_ONLY"
echo ""

# ── Track pass/fail for summary ──────────────────────────
ERRORS=()

# ── Step 1: Git pull ──────────────────────────────────────
if [[ "$RESTART_ONLY" == "false" ]]; then
  step "Step 1: Pull latest code from main"

  # Abort if working tree is dirty (uncommitted local changes)
  if ! git diff --quiet || ! git diff --cached --quiet; then
    error "Working tree is dirty. Please commit or stash changes before deploying."
    error "  git stash        # to stash your changes"
    error "  git status       # to see what's changed"
    exit 1
  fi

  CURRENT_BRANCH=$(git rev-parse --abbrev-ref HEAD)
  if [[ "$CURRENT_BRANCH" != "main" ]]; then
    warn "Not on main branch (currently on '$CURRENT_BRANCH'). Pulling origin/main anyway."
  fi

  git pull origin main
  success "Code updated to $(git rev-parse --short HEAD)"
else
  info "Skipping git pull (--restart-only)"
fi

# ── Step 2: Install dependencies ─────────────────────────
if [[ "$SKIP_INSTALL" == "false" && "$RESTART_ONLY" == "false" ]]; then
  step "Step 2: Install dependencies"

  info "Installing root npm dependencies..."
  npm ci --prefer-offline || npm ci
  success "Root npm dependencies installed"

  info "Installing devio-x402-server dependencies..."
  (cd devio-x402-server && npm ci --prefer-offline || npm ci)
  success "x402 server dependencies installed"

  info "Installing Python ML dependencies..."
  if command -v pip3 &>/dev/null; then
    pip3 install -r ml/requirements.txt --quiet
  elif command -v pip &>/dev/null; then
    pip install -r ml/requirements.txt --quiet
  else
    warn "pip not found — skipping Python dependencies"
    ERRORS+=("pip not found; ML dependencies not installed")
  fi
  success "Python ML dependencies installed"
else
  info "Skipping dependency installation (--skip-install or --restart-only)"
fi

# ── Step 3: Prisma migrations ────────────────────────────
if [[ "$RESTART_ONLY" == "false" ]]; then
  step "Step 3: Run Prisma database migrations"

  if [[ -f "devio-x402-server/prisma/schema.prisma" ]]; then
    (cd devio-x402-server && npx prisma migrate deploy) && success "Prisma migrations applied" \
      || { error "Prisma migrations failed"; ERRORS+=("Prisma migrate deploy failed"); }
  else
    warn "No Prisma schema found at devio-x402-server/prisma/schema.prisma — skipping migrations"
  fi
else
  info "Skipping Prisma migrations (--restart-only)"
fi

# ── Step 4: Reload PM2 processes ─────────────────────────
step "Step 4: Reload PM2 processes (zero-downtime)"

if ! command -v pm2 &>/dev/null; then
  error "pm2 not found. Install globally: npm install -g pm2"
  ERRORS+=("pm2 not found")
else
  pm2 reload ecosystem.config.js --env production && success "PM2 processes reloaded" \
    || { error "PM2 reload failed — attempting restart"; pm2 restart ecosystem.config.js --env production; }

  pm2 save && success "PM2 process list saved (survives reboot)"
fi

# ── Step 5: Health checks ─────────────────────────────────
step "Step 5: Health checks"

# Wait a moment for processes to settle
sleep 3

info "Checking x402 server health (port 4020)..."
if curl -sf --max-time 10 http://localhost:4020/health > /dev/null 2>&1; then
  success "x402 server is healthy ✓"
else
  error "x402 server health check FAILED (http://localhost:4020/health)"
  ERRORS+=("x402 server health check failed")
fi

info "Checking ML inference server health (port 5050)..."
if curl -sf --max-time 10 http://localhost:5050/health > /dev/null 2>&1; then
  success "ML inference server is healthy ✓"
else
  warn "ML inference server not responding on port 5050 (may still be starting up)"
  ERRORS+=("ML inference server not responding on port 5050")
fi

info "Checking Redis connectivity..."
if [[ -n "${REDIS_URL:-}" ]]; then
  if command -v redis-cli &>/dev/null; then
    REDIS_HOST=$(echo "$REDIS_URL" | sed -E 's|redis://([^:]+):([0-9]+).*|\1|')
    REDIS_PORT=$(echo "$REDIS_URL" | sed -E 's|redis://([^:]+):([0-9]+).*|\2|')
    if redis-cli -h "${REDIS_HOST:-localhost}" -p "${REDIS_PORT:-6379}" ping > /dev/null 2>&1; then
      success "Redis is healthy ✓"
    else
      warn "Redis not responding — rate limiter will use in-memory fallback"
      ERRORS+=("Redis not responding on ${REDIS_HOST:-localhost}:${REDIS_PORT:-6379}")
    fi
  else
    warn "redis-cli not available — skipping Redis health check"
  fi
else
  info "REDIS_URL not set — rate limiter using in-memory store"
fi

# ── Step 6: Status summary ────────────────────────────────
step "Step 6: PM2 status"
pm2 list 2>/dev/null || warn "Could not list PM2 processes"

echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║             Deployment Summary           ║${NC}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════╝${NC}"
echo "  Finished: $(date)"
echo "  Commit:   $(git rev-parse --short HEAD 2>/dev/null || echo 'unknown')"
echo "  Log:      $LOG_FILE"
echo ""

if [[ ${#ERRORS[@]} -eq 0 ]]; then
  echo -e "  ${GREEN}${BOLD}✅ Deploy SUCCESSFUL — no errors${NC}"
else
  echo -e "  ${RED}${BOLD}⚠️  Deploy completed with ${#ERRORS[@]} warning(s)/error(s):${NC}"
  for err in "${ERRORS[@]}"; do
    echo -e "    ${RED}✗${NC} $err"
  done
  echo ""
  echo -e "  ${YELLOW}Check the log file for details: $LOG_FILE${NC}"
  # Exit with code 1 so CI/cron jobs know something went wrong
  exit 1
fi
echo ""
