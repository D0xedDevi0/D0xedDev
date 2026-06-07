#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# D0xedDev — Quick .env Validation
# ═══════════════════════════════════════════════════════════
#
# Validates .env configuration without deploying anything.
# Run this before deploy to catch config issues early.
#
# Usage: ./scripts/env-check.sh

set -euo pipefail

# ── Colours ──────────────────────────────────────────────
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

pass()  { echo -e "  ${GREEN}[PASS]${NC}  $*"; }
fail()  { echo -e "  ${RED}[FAIL]${NC}  $*"; FAILURES+=("$*"); }
warn()  { echo -e "  ${YELLOW}[WARN]${NC}  $*"; WARNINGS+=("$*"); }
info()  { echo -e "  ${CYAN}[INFO]${NC}  $*"; }

FAILURES=()
WARNINGS=()

echo ""
echo -e "${BOLD}${CYAN}╔════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║  D0xedDev — .env Configuration Check  ║${NC}"
echo -e "${BOLD}${CYAN}╚════════════════════════════════════════╝${NC}"
echo ""

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$REPO_ROOT/.env"
ENV_EXAMPLE="$REPO_ROOT/.env.example"

# ── Locate .env ───────────────────────────────────────────
if [[ ! -f "$ENV_FILE" ]]; then
  fail ".env not found at $ENV_FILE"
  echo -e "\n  ${RED}Create it first:${NC}  cp .env.example .env"
  exit 1
fi

pass ".env file found ✓"

# Source .env (only KEY=VALUE lines, no comments or blanks)
set -o allexport
# shellcheck disable=SC1090
source <(grep -E '^[A-Z_][A-Z0-9_]*=' "$ENV_FILE" | grep -v '^#')
set +o allexport

# ── Helper: check var is non-empty and not a placeholder ──
check_var() {
  local var_name="$1"
  local placeholder="${2:-}"
  local value="${!var_name:-}"

  if [[ -z "$value" ]]; then
    fail "$var_name is empty"
    return
  fi

  if [[ -n "$placeholder" && "$value" == *"$placeholder"* ]]; then
    fail "$var_name still contains placeholder value: '$placeholder'"
    return
  fi

  pass "$var_name is set ✓"
}

# ── 1. Required production vars ───────────────────────────
echo -e "${BOLD}Required variables:${NC}"

check_var "X402_NETWORK"
check_var "CDP_JWT_API_KEY_NAME" "YOUR_ORG_ID"
check_var "ALCHEMY_API_KEY" "your-alchemy-api-key-here"
check_var "DATABASE_URL" "password@localhost"
check_var "X402_PAYMENT_ADDRESS" "YourWalletAddressHere"
check_var "WALLET_PRIVATE_KEY" "your-wallet-private-key-here"
check_var "SENTRY_DSN_BACKEND" "xxxxx"
check_var "OPENAI_API_KEY" "sk-..."

# ── 2. CDP key PEM format (ECDSA P-256) ──────────────────
echo ""
echo -e "${BOLD}CDP key format:${NC}"

CDP_SECRET="${CDP_JWT_API_KEY_SECRET:-}"
if [[ -z "$CDP_SECRET" ]]; then
  fail "CDP_JWT_API_KEY_SECRET is empty"
elif [[ "$CDP_SECRET" == *"BEGIN EC PRIVATE KEY"* ]]; then
  pass "CDP_JWT_API_KEY_SECRET contains ECDSA P-256 PEM header ✓"
elif [[ "$CDP_SECRET" == *"BEGIN"* ]]; then
  warn "CDP_JWT_API_KEY_SECRET contains a PEM key but not an EC key — ensure it is ECDSA P-256 (ES256), NOT Ed25519"
else
  fail "CDP_JWT_API_KEY_SECRET does not look like a PEM key (missing 'BEGIN EC PRIVATE KEY')"
fi

# ── 3. Ethereum address format ────────────────────────────
echo ""
echo -e "${BOLD}Ethereum address format:${NC}"

PAYMENT_ADDR="${X402_PAYMENT_ADDRESS:-}"
if [[ "${PAYMENT_ADDR}" =~ ^0x[0-9a-fA-F]{40}$ ]]; then
  pass "X402_PAYMENT_ADDRESS is a valid Ethereum address ✓"
elif [[ -n "$PAYMENT_ADDR" ]]; then
  fail "X402_PAYMENT_ADDRESS '${PAYMENT_ADDR}' is not a valid Ethereum address (must be 0x + 40 hex chars)"
fi

# ── 4. Dry-run flags (warnings only) ─────────────────────
echo ""
echo -e "${BOLD}Dry-run flags:${NC}"

if [[ "${FLYWHEEL_DRY_RUN:-true}" == "true" ]]; then
  warn "FLYWHEEL_DRY_RUN=true — flywheel burns are logged but NOT executed on-chain"
  warn "  → Set FLYWHEEL_DRY_RUN=false in .env when ready for live burns"
else
  info "FLYWHEEL_DRY_RUN=false — live on-chain burns enabled"
fi

if [[ "${SOCIAL_DRY_RUN:-true}" == "true" ]]; then
  warn "SOCIAL_DRY_RUN=true — social engine is running in dry-run mode (no real tweets)"
  warn "  → Set SOCIAL_DRY_RUN=false in .env when content quality is verified"
else
  info "SOCIAL_DRY_RUN=false — live Twitter posting enabled"
fi

if [[ "${FARCASTER_DRY_RUN:-true}" == "true" ]]; then
  warn "FARCASTER_DRY_RUN=true — Farcaster cross-posts are simulated (no real casts)"
  warn "  → Set FARCASTER_DRY_RUN=false in .env when ready to post live to Farcaster"
else
  info "FARCASTER_DRY_RUN=false — live Farcaster posting enabled"
fi

if [[ "${MOLTBOOK_DRY_RUN:-true}" == "true" ]]; then
  warn "MOLTBOOK_DRY_RUN=true — Moltbook cross-posts are simulated (no real posts)"
  warn "  → Set MOLTBOOK_DRY_RUN=false in .env when ready to post live to Moltbook"
else
  info "MOLTBOOK_DRY_RUN=false — live Moltbook posting enabled"
fi

# ── 5. Network check ──────────────────────────────────────
echo ""
echo -e "${BOLD}Network configuration:${NC}"

NETWORK="${X402_NETWORK:-}"
if [[ "$NETWORK" == "mainnet" ]]; then
  pass "X402_NETWORK=mainnet (production) ✓"
elif [[ "$NETWORK" == "testnet" ]]; then
  warn "X402_NETWORK=testnet — this is a TESTNET configuration, not production mainnet"
  warn "  → Change X402_NETWORK=mainnet in .env before going live"
else
  fail "X402_NETWORK='${NETWORK}' is not a recognized value (use 'mainnet' or 'testnet')"
fi

# ── 6. Database connectivity ──────────────────────────────
echo ""
echo -e "${BOLD}Database connectivity:${NC}"

if [[ -f "$REPO_ROOT/devio-x402-server/prisma/schema.prisma" ]]; then
  info "Testing database connection via Prisma..."
  if (cd "$REPO_ROOT/devio-x402-server" && \
      DATABASE_URL="${DATABASE_URL:-}" \
      npx prisma db execute --stdin <<< "SELECT 1" > /dev/null 2>&1); then
    pass "Database connection successful ✓"
  else
    fail "Database connection failed — check DATABASE_URL in .env"
    warn "  DATABASE_URL format: postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public"
  fi
else
  warn "Prisma schema not found — skipping database connectivity check"
fi

# ── 7. Cross-check against .env.example ──────────────────
if [[ -f "$ENV_EXAMPLE" ]]; then
  echo ""
  echo -e "${BOLD}Cross-check against .env.example:${NC}"

  MISSING=()
  while IFS= read -r line; do
    # Extract variable name from KEY=value lines
    if [[ "$line" =~ ^([A-Z_][A-Z0-9_]*)= ]]; then
      var="${BASH_REMATCH[1]}"
      # Check if var is defined in .env
      if ! grep -qE "^${var}=" "$ENV_FILE"; then
        MISSING+=("$var")
      fi
    fi
  done < <(grep -v '^#' "$ENV_EXAMPLE")

  if [[ ${#MISSING[@]} -eq 0 ]]; then
    pass "All variables from .env.example are present in .env ✓"
  else
    for m in "${MISSING[@]}"; do
      warn "Variable from .env.example not set in .env: $m"
    done
  fi
fi

# ── 8. ML / Basescan (optional) ──────────────────────────
echo ""
echo -e "${BOLD}ML / Basescan (optional):${NC}"

BASESCAN_KEY="${BASESCAN_API_KEY:-}"
if [[ -z "$BASESCAN_KEY" ]]; then
  warn "BASESCAN_API_KEY not set — ML data pipeline cannot fetch live Basescan token data"
  warn "  → Get a free key at https://basescan.org/myapikey and add BASESCAN_API_KEY to .env"
else
  pass "BASESCAN_API_KEY is set ✓"
fi

# ── 9. Redis connectivity (optional) ─────────────────────
echo ""
echo -e "${BOLD}Redis connectivity (optional):${NC}"

REDIS="${REDIS_URL:-}"
if [[ -z "$REDIS" ]]; then
  warn "REDIS_URL not set — rate limiter will use in-memory store (single-process only)"
  warn "  → Set REDIS_URL=redis://localhost:6379 for multi-process PM2 deployments"
else
  if command -v redis-cli &>/dev/null; then
    # Extract host:port from redis://host:port
    REDIS_HOST=$(echo "$REDIS" | sed -E 's|redis://([^:]+):([0-9]+).*|\1|')
    REDIS_PORT=$(echo "$REDIS" | sed -E 's|redis://([^:]+):([0-9]+).*|\2|')
    if redis-cli -h "${REDIS_HOST:-localhost}" -p "${REDIS_PORT:-6379}" ping > /dev/null 2>&1; then
      pass "Redis connection successful (${REDIS_HOST:-localhost}:${REDIS_PORT:-6379}) ✓"
    else
      fail "Redis connection failed — check REDIS_URL and ensure redis-server is running"
    fi
  else
    warn "redis-cli not found — cannot verify Redis connectivity (install redis-tools to enable this check)"
  fi
fi

# ── 10. Trading live-readiness gate (redacted, non-mutating) ─────────────────────
echo ""
echo -e "${BOLD}Trading live-readiness gate:${NC}"

if command -v npm &>/dev/null; then
  READINESS_OUTPUT=""
  READINESS_STATUS=0
  if READINESS_OUTPUT=$(cd "$REPO_ROOT" && npm run --silent trading:live:readiness 2>&1); then
    READINESS_STATUS=0
  else
    READINESS_STATUS=$?
  fi

  echo "$READINESS_OUTPUT"

  if echo "$READINESS_OUTPUT" | grep -q '"overallReady": true'; then
    pass "Trading live-readiness report overallReady=true ✓"
  else
    warn "Live trading is still blocked unless the readiness report says overallReady=true"
    warn "  → Review blockers above; this report is redacted and non-mutating"
    if [[ "${TRADING_READINESS_REQUIRED:-false}" == "true" ]]; then
      fail "TRADING_READINESS_REQUIRED=true but trading live-readiness is not overallReady=true"
    fi
  fi

  if [[ $READINESS_STATUS -ne 0 && "${TRADING_READINESS_REQUIRED:-false}" == "true" ]]; then
    fail "npm run trading:live:readiness exited with status $READINESS_STATUS"
  fi
else
  warn "npm not found — skipping trading live-readiness report"
fi

# ── Summary ───────────────────────────────────────────────
echo ""
echo -e "${BOLD}${CYAN}╔════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║            Validation Summary          ║${NC}"
echo -e "${BOLD}${CYAN}╚════════════════════════════════════════╝${NC}"
echo ""

TOTAL_FAILS=${#FAILURES[@]}
TOTAL_WARNS=${#WARNINGS[@]}

if [[ $TOTAL_WARNS -gt 0 ]]; then
  echo -e "  ${YELLOW}${TOTAL_WARNS} warning(s) — review before deploying to production${NC}"
fi

if [[ $TOTAL_FAILS -eq 0 ]]; then
  echo -e "  ${GREEN}${BOLD}✅ .env validation PASSED — safe to deploy${NC}"
  echo ""
  echo -e "  Next: ${CYAN}./scripts/deploy.sh${NC}"
else
  echo -e "  ${RED}${BOLD}❌ ${TOTAL_FAILS} validation error(s) found:${NC}"
  for f in "${FAILURES[@]}"; do
    echo -e "    ${RED}✗${NC}  $f"
  done
  echo ""
  echo -e "  ${YELLOW}Fix the issues above, then re-run: ./scripts/env-check.sh${NC}"
  exit 1
fi
echo ""
