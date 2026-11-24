#!/usr/bin/env bash
# ============================================================================
# RETIRED 2026-11-23 - DO NOT RUN. PM2-era deploy path (git pull -> npm ci ->
# prisma migrate -> pm2 reload). It assumes PM2 and a hand-managed host, neither of
# which exists here: production builds a local Docker image and rolls it with Docker
# Compose under systemd. Live path: docs/DEPLOY.md (d0xeddev-auto-deploy.timer).
# ============================================================================
# ═══════════════════════════════════════════════════════════
# D0xedDev Agent Hub — VPS Deployment Script
# ═══════════════════════════════════════════════════════════
#
# Usage:
#   ./scripts/deploy.sh                   # Full deploy
#   ./scripts/deploy.sh --skip-install    # Skip npm/pip install (faster restarts)
#   ./scripts/deploy.sh --restart-only    # Only restart PM2 processes, no git pull
#   ./scripts/deploy.sh --ci              # CI mode: structured JSON summaries
#
# This script:
#   1. Acquires deploy lock (prevents concurrent deploys)
#   2. Pulls latest code from main (unless --restart-only)
#   3. Installs/updates dependencies (unless --skip-install or --restart-only)
#   4. Runs Prisma migrations
#   5. Restarts all PM2 processes with zero downtime
#   6. Runs comprehensive post-deploy verification
#   7. Outputs a coloured status summary (or JSON in --ci mode)
#
# Logs everything to logs/deploy/deploy-YYYYMMDD-HHMMSS.log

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
CI_MODE=false
# CI deploy workflow may hard-reset to exact commit before calling this script.
# In that case we can safely skip git pull to avoid requiring VPS origin credentials.
SKIP_GIT_PULL="${SKIP_GIT_PULL:-false}"

for arg in "$@"; do
  case $arg in
    --skip-install) SKIP_INSTALL=true ;;
    --restart-only) RESTART_ONLY=true ;;
    --ci)           CI_MODE=true ;;
    *) warn "Unknown flag: $arg" ;;
  esac
done

# ── Paths ─────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

# ── Load environment from repo-local files (if present) ───
# This keeps deploy/verify behavior consistent with runtime expectations.
if [[ -f ".env" ]]; then
  # shellcheck disable=SC1091
  set -a; source .env; set +a
fi
if [[ -f "devio-x402-server/.env" ]]; then
  # shellcheck disable=SC1091
  set -a; source devio-x402-server/.env; set +a
fi

# ── Source deploy lock ────────────────────────────────────
# shellcheck source=scripts/deploy-lock.sh
source "$SCRIPT_DIR/deploy-lock.sh"

# ── Acquire lock — released automatically on exit ────────
acquire_deploy_lock
trap 'release_deploy_lock' EXIT

# ── Logging ───────────────────────────────────────────────
mkdir -p logs/deploy
LOG_FILE="logs/deploy/deploy-$(date +%Y%m%d-%H%M%S).log"
# Tee all output to log file while still printing to terminal
exec > >(tee -a "$LOG_FILE") 2>&1

# ── Export commit SHA for Sentry release tracking ────────
export GIT_COMMIT_SHA
GIT_COMMIT_SHA="$(git rev-parse HEAD 2>/dev/null || echo 'unknown')"

if [[ "$CI_MODE" == "false" ]]; then
  echo ""
  echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════╗${NC}"
  echo -e "${BOLD}${CYAN}║  D0xedDev Agent Hub — VPS Deploy Script  ║${NC}"
  echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════╝${NC}"
  echo "  Started:  $(date)"
  echo "  Commit:   ${GIT_COMMIT_SHA:0:12}"
  echo "  Log:      $LOG_FILE"
  echo "  Flags:    SKIP_INSTALL=$SKIP_INSTALL  RESTART_ONLY=$RESTART_ONLY  CI_MODE=$CI_MODE"
  echo ""
fi

# ── Track pass/fail for summary ──────────────────────────
ERRORS=()

# ── Step 1: Git pull ──────────────────────────────────────
if [[ "$RESTART_ONLY" == "false" ]]; then
  step "Step 1: Pull latest code from main"

  # CI fallback path: workflow already reset to target commit on VPS.
  if [[ "$SKIP_GIT_PULL" == "true" ]]; then
    info "Skipping git pull (SKIP_GIT_PULL=true; using pre-seeded commit)"
  else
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
    GIT_COMMIT_SHA="$(git rev-parse HEAD)"
    success "Code updated to $(git rev-parse --short HEAD)"
  fi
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
    warn "pip not found — attempting to install python3-pip"
    if command -v apt-get &>/dev/null; then
      if [[ "$(id -u)" -eq 0 ]]; then
        apt-get update -y && apt-get install -y python3-pip || true
      elif command -v sudo &>/dev/null; then
        sudo apt-get update -y && sudo apt-get install -y python3-pip || true
      fi
    fi

    if command -v pip3 &>/dev/null; then
      pip3 install -r ml/requirements.txt --quiet
    elif command -v pip &>/dev/null; then
      pip install -r ml/requirements.txt --quiet
    else
      warn "pip still not available — skipping Python dependencies"
      ERRORS+=("pip not found; ML dependencies not installed")
    fi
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
  warn "pm2 not found — attempting global install"
  if command -v npm &>/dev/null; then
    if [[ "$(id -u)" -eq 0 ]]; then
      npm install -g pm2 >/dev/null 2>&1 || true
    elif command -v sudo &>/dev/null; then
      sudo npm install -g pm2 >/dev/null 2>&1 || true
    fi
  fi
fi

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

# ── Step 6: Post-deploy verification ────────────────────
step "Step 6: Post-deploy verification"

VERIFY_SCRIPT="$SCRIPT_DIR/verify-deploy.sh"
VERIFY_FAILED=false
if [[ -x "$VERIFY_SCRIPT" ]]; then
  VERIFY_FLAGS="--expected-sha $GIT_COMMIT_SHA"
  [[ "$CI_MODE" == "true" ]] && VERIFY_FLAGS="$VERIFY_FLAGS --json"

  # shellcheck disable=SC2086
  if "$VERIFY_SCRIPT" $VERIFY_FLAGS; then
    success "Post-deploy verification passed ✓"
  else
    verify_exit=$?
    if [[ "$verify_exit" -eq 2 ]]; then
      warn "Verification passed with warnings — review output above"
    else
      error "Post-deploy verification FAILED"
      error "Deployment is live but verification detected critical issues."
      error "Do NOT auto-rollback — investigate manually:"
      error "  pm2 logs --lines 100"
      error "  ./scripts/verify-deploy.sh"
      VERIFY_FAILED=true
      ERRORS+=("Post-deploy verification failed — manual investigation required")
    fi
  fi
else
  warn "verify-deploy.sh not found or not executable — skipping verification"
fi

# ── Step 7: Status summary ────────────────────────────────
step "Step 7: PM2 status"
pm2 list 2>/dev/null || warn "Could not list PM2 processes"

echo ""

if [[ "$CI_MODE" == "true" ]]; then
  # Structured JSON summary for CI
  if [[ ${#ERRORS[@]} -eq 0 ]]; then
    overall="success"
  else
    overall="failure"
  fi
  errors_json="["
  for i in "${!ERRORS[@]}"; do
    [[ $i -gt 0 ]] && errors_json+=","
    escaped=$(printf '%s' "${ERRORS[$i]}" | sed 's/\\/\\\\/g; s/"/\\"/g')
    errors_json+="\"${escaped}\""
  done
  errors_json+="]"
  echo "{\"status\":\"${overall}\",\"commit\":\"${GIT_COMMIT_SHA}\",\"short_sha\":\"${GIT_COMMIT_SHA:0:12}\",\"log\":\"${LOG_FILE}\",\"errors\":${errors_json},\"timestamp\":\"$(date -u '+%Y-%m-%dT%H:%M:%SZ')\"}"
else
  echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════╗${NC}"
  echo -e "${BOLD}${CYAN}║             Deployment Summary           ║${NC}"
  echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════╝${NC}"
  echo "  Finished: $(date)"
  echo "  Commit:   $(git rev-parse --short HEAD 2>/dev/null || echo 'unknown')"
  echo "  Log:      $LOG_FILE"
  echo ""
fi

if [[ ${#ERRORS[@]} -eq 0 ]]; then
  [[ "$CI_MODE" == "false" ]] && echo -e "  ${GREEN}${BOLD}✅ Deploy SUCCESSFUL — no errors${NC}"
else
  [[ "$CI_MODE" == "false" ]] && echo -e "  ${RED}${BOLD}⚠️  Deploy completed with ${#ERRORS[@]} warning(s)/error(s):${NC}"
  [[ "$CI_MODE" == "false" ]] && for err in "${ERRORS[@]}"; do
    echo -e "    ${RED}✗${NC} $err"
  done
  [[ "$CI_MODE" == "false" ]] && echo "" && echo -e "  ${YELLOW}Check the log file for details: $LOG_FILE${NC}"
  # Exit with code 1 so CI/cron jobs know something went wrong
  exit 1
fi
[[ "$CI_MODE" == "false" ]] && echo ""
