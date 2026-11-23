#!/usr/bin/env bash
# ARCHIVED PM2-era rollback script — kept for history only. It reloads PM2 processes,
# which the current architecture does not use. Use scripts/rollback.sh instead.
# ═══════════════════════════════════════════════════════════
# D0xedDev Agent Hub — Emergency Rollback Script
# ═══════════════════════════════════════════════════════════
#
# Usage:
#   ./scripts/rollback.sh                   # rolls back to HEAD~1
#   ./scripts/rollback.sh <commit-sha>      # rolls back to specific SHA
#   ./scripts/rollback.sh --list            # show recent commits to pick from
#
# This script:
#   1. Validates the target SHA
#   2. Acquires deploy lock
#   3. Checks out the target commit
#   4. Re-installs dependencies
#   5. Runs Prisma migrations if migration files differ
#   6. Reloads PM2 processes
#   7. Runs post-deploy verification
#   8. Logs the rollback event

set -euo pipefail

# ── Colours ──────────────────────────────────────────────
GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'
CYAN='\033[0;36m';  BOLD='\033[1m';      NC='\033[0m'

info()    { echo -e "${CYAN}[INFO]${NC}  $*"; }
success() { echo -e "${GREEN}[OK]${NC}    $*"; }
warn()    { echo -e "${YELLOW}[WARN]${NC}  $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*" >&2; }
step()    { echo -e "\n${BOLD}${CYAN}▶ $*${NC}"; }

# ── Paths ─────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

# ── Source deploy lock ────────────────────────────────────
# shellcheck source=scripts/deploy-lock.sh
source "$SCRIPT_DIR/deploy-lock.sh"

# ── Arguments ─────────────────────────────────────────────
TARGET_SHA=""
for arg in "$@"; do
  case "$arg" in
    --list)
      echo ""
      echo -e "${BOLD}Recent commits (most recent first):${NC}"
      git --no-pager log --oneline -20
      echo ""
      echo "Usage: $0 <commit-sha>"
      exit 0
      ;;
    --*)
      warn "Unknown flag: $arg"
      ;;
    *)
      TARGET_SHA="$arg"
      ;;
  esac
done

# Default: roll back to HEAD~1
if [[ -z "$TARGET_SHA" ]]; then
  TARGET_SHA="$(git rev-parse HEAD~1 2>/dev/null || "")"
  if [[ -z "$TARGET_SHA" ]]; then
    error "No previous commit found."
    exit 1
  fi
  warn "No SHA provided — rolling back to HEAD~1: ${TARGET_SHA:0:12}"
fi

# Validate the SHA resolves to a real commit
if ! git rev-parse --verify "${TARGET_SHA}^{commit}" &>/dev/null; then
  error "Invalid commit SHA: $TARGET_SHA"
  error "Run '$0 --list' to see recent commits."
  exit 1
fi

FULL_SHA="$(git rev-parse "${TARGET_SHA}^{commit}")"
CURRENT_SHA="$(git rev-parse HEAD)"
SHORT_SHA="${FULL_SHA:0:12}"

# ── Logging ───────────────────────────────────────────────
ROLLBACK_LOG_DIR="$REPO_ROOT/logs/deploy"
mkdir -p "$ROLLBACK_LOG_DIR"
LOG_FILE="${ROLLBACK_LOG_DIR}/rollback-$(date +%Y%m%d-%H%M%S).log"
exec > >(tee -a "$LOG_FILE") 2>&1

echo ""
echo -e "${BOLD}${RED}╔══════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${RED}║  D0xedDev Agent Hub — Emergency Rollback ║${NC}"
echo -e "${BOLD}${RED}╚══════════════════════════════════════════╝${NC}"
echo "  Started:    $(date)"
echo "  Current:    ${CURRENT_SHA:0:12}"
echo "  Rolling to: ${SHORT_SHA}"
echo "  Log:        $LOG_FILE"
echo ""

# Safety confirmation (skipped in CI)
if [[ -t 0 && -z "${CI:-}" && -z "${GITHUB_ACTIONS:-}" ]]; then
  echo -e "${YELLOW}⚠️  You are about to roll back the production deployment.${NC}"
  echo -e "   Current SHA:  ${CURRENT_SHA:0:12}"
  echo -e "   Target SHA:   ${SHORT_SHA}"
  echo -n "   Type 'rollback' to confirm: "
  read -r confirmation
  if [[ "$confirmation" != "rollback" ]]; then
    echo "Rollback cancelled."
    exit 0
  fi
fi

# ── Acquire deploy lock ───────────────────────────────────
acquire_deploy_lock
trap 'release_deploy_lock' EXIT

# ── Step 1: Checkout target commit ────────────────────────
step "Step 1: Checking out ${SHORT_SHA}"

# Ensure clean working tree
if ! git diff --quiet || ! git diff --cached --quiet; then
  warn "Working tree is dirty — stashing changes before rollback"
  git stash push -m "rollback-stash-$(date +%s)"
fi

git checkout "$FULL_SHA"
success "Checked out commit: ${SHORT_SHA}"

# ── Step 2: Install dependencies ─────────────────────────
step "Step 2: Re-installing dependencies"

info "Installing root npm dependencies..."
npm ci --prefer-offline || npm ci
success "Root npm dependencies installed"

info "Installing devio-x402-server dependencies..."
(cd devio-x402-server && npm ci --prefer-offline || npm ci)
success "x402 server dependencies installed"

if command -v pip3 &>/dev/null; then
  info "Installing Python ML dependencies..."
  pip3 install -r ml/requirements.txt --quiet
  success "Python ML dependencies installed"
fi

# ── Step 3: Prisma migrations (conditional) ──────────────
step "Step 3: Prisma migrations check"

if [[ -f "devio-x402-server/prisma/schema.prisma" ]]; then
  MIGRATION_DIR="devio-x402-server/prisma/migrations"
  if [[ -d "$MIGRATION_DIR" ]]; then
    MIGRATION_FILES_CHANGED=$(git diff --name-only "${CURRENT_SHA}" "${FULL_SHA}" -- "$MIGRATION_DIR" 2>/dev/null | wc -l || echo 0)
    if [[ "$MIGRATION_FILES_CHANGED" -gt 0 ]]; then
      warn "${MIGRATION_FILES_CHANGED} migration file(s) differ between commits — running prisma migrate deploy"
      (cd devio-x402-server && npx prisma migrate deploy) \
        && success "Prisma migrations applied" \
        || { error "Prisma migration failed — manual intervention required"; exit 1; }
    else
      info "No migration changes detected — skipping prisma migrate"
    fi
  fi
else
  info "No Prisma schema found — skipping migrations"
fi

# ── Step 4: Reload PM2 ────────────────────────────────────
step "Step 4: Reload PM2 processes"

if ! command -v pm2 &>/dev/null; then
  error "pm2 not found. Install: npm install -g pm2"
  exit 1
fi

pm2 reload ecosystem.config.js --env production \
  && success "PM2 processes reloaded" \
  || { error "PM2 reload failed — attempting restart"; pm2 restart ecosystem.config.js --env production; }

pm2 save && success "PM2 process list saved"

# Wait for processes to settle
sleep 5

# ── Step 5: Post-rollback verification ───────────────────
step "Step 5: Running post-rollback verification"

VERIFY_SCRIPT="$SCRIPT_DIR/verify-deploy.sh"
if [[ -x "$VERIFY_SCRIPT" ]]; then
  if "$VERIFY_SCRIPT" --expected-sha "$FULL_SHA"; then
    success "Post-rollback verification passed"
  else
    verify_exit=$?
    if [[ "$verify_exit" -eq 2 ]]; then
      warn "Rollback verification passed with warnings — review above"
    else
      error "Post-rollback verification FAILED"
      error "Manual intervention required!"
      error "Current state: rolled back to ${SHORT_SHA}"
    fi
  fi
else
  warn "verify-deploy.sh not found or not executable — skipping verification"
fi

# ── Step 6: Log rollback event ────────────────────────────
ROLLBACK_EVENT_FILE="$REPO_ROOT/logs/deploy/rollback-history.log"
{
  echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') | FROM=${CURRENT_SHA:0:12} | TO=${SHORT_SHA} | USER=${USER:-ci} | RUN=${GITHUB_RUN_ID:-manual}"
} >> "$ROLLBACK_EVENT_FILE"

echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║           Rollback Summary               ║${NC}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════╝${NC}"
echo "  Finished:   $(date)"
echo "  Rolled to:  ${SHORT_SHA}"
echo "  Log:        $LOG_FILE"
echo ""
echo -e "  ${GREEN}${BOLD}✅ Rollback complete — verify traffic is healthy${NC}"
echo ""
echo -e "  ${YELLOW}Next steps:${NC}"
echo -e "  1. Monitor PM2 logs: pm2 logs --lines 50"
echo -e "  2. Check error rates in Sentry"
echo -e "  3. Investigate the failure in the reverted commit before re-deploying"
echo ""
