#!/usr/bin/env bash
# ============================================================================
# PM2-ERA - DO NOT RELY ON THIS. It drives `pm2` (start/reload/logs), which is not
# installed any more: production is Docker Compose under systemd, and deploys are
# automatic. Reference only. Current runbooks: docs/GO_LIVE.md + docs/DEPLOY.md.
# ============================================================================
# ═══════════════════════════════════════════════════════════
# D0xedDev — Mainnet Verification Checklist
# ═══════════════════════════════════════════════════════════
#
# Run this after deploying to confirm the mainnet deployment
# is fully operational and the x402 payment flow is live.
#
# Usage: ./scripts/verify-mainnet.sh

set -euo pipefail

# ── Colours ──────────────────────────────────────────────
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

# ── Helpers ───────────────────────────────────────────────
pass()  { echo -e "  ${GREEN}[PASS]${NC}  $*"; }
fail()  { echo -e "  ${RED}[FAIL]${NC}  $*"; FAILURES+=("$*"); }
warn()  { echo -e "  ${YELLOW}[WARN]${NC}  $*"; WARNINGS+=("$*"); }
step()  { echo -e "\n${BOLD}${CYAN}▶ $*${NC}"; }

FAILURES=()
WARNINGS=()

echo ""
echo -e "${BOLD}${CYAN}╔════════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║  D0xedDev — Mainnet Verification Checklist ║${NC}"
echo -e "${BOLD}${CYAN}╚════════════════════════════════════════════╝${NC}"
echo "  Timestamp: $(date)"
echo ""

# ── Check 1: .env file & required variables ───────────────
step "Check 1: .env configuration"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$REPO_ROOT/.env"

if [[ ! -f "$ENV_FILE" ]]; then
  fail ".env file not found at $ENV_FILE"
  echo -e "\n  ${RED}Cannot continue without .env — exiting.${NC}"
  exit 1
fi

# Source the .env file safely (only export valid KEY=VALUE lines)
set -o allexport
# shellcheck disable=SC1090
source <(grep -E '^[A-Z_][A-Z0-9_]*=' "$ENV_FILE" | grep -v '^#')
set +o allexport

# X402_NETWORK must be 'mainnet'
if [[ "${X402_NETWORK:-}" == "mainnet" ]]; then
  pass "X402_NETWORK=mainnet ✓"
else
  fail "X402_NETWORK is '${X402_NETWORK:-unset}' — must be 'mainnet' for production"
fi

# CDP_JWT_API_KEY_NAME: must not be empty or placeholder
if [[ -n "${CDP_JWT_API_KEY_NAME:-}" && "${CDP_JWT_API_KEY_NAME}" != *"YOUR_ORG_ID"* ]]; then
  pass "CDP_JWT_API_KEY_NAME is set ✓"
else
  fail "CDP_JWT_API_KEY_NAME is empty or still a placeholder value"
fi

# CDP_JWT_API_KEY_SECRET: must contain "BEGIN" (PEM format)
if [[ -n "${CDP_JWT_API_KEY_SECRET:-}" && "${CDP_JWT_API_KEY_SECRET}" == *"BEGIN"* ]]; then
  pass "CDP_JWT_API_KEY_SECRET looks like a valid PEM key ✓"
else
  fail "CDP_JWT_API_KEY_SECRET is empty or does not look like a PEM private key (missing 'BEGIN')"
fi

# X402_PAYMENT_ADDRESS: must start with 0x and be 42 chars
PAYMENT_ADDR="${X402_PAYMENT_ADDRESS:-}"
if [[ "${PAYMENT_ADDR}" =~ ^0x[0-9a-fA-F]{40}$ ]]; then
  pass "X402_PAYMENT_ADDRESS is a valid Ethereum address ✓"
else
  fail "X402_PAYMENT_ADDRESS is invalid: '${PAYMENT_ADDR}' (must be 0x + 40 hex chars)"
fi

# ALCHEMY_API_KEY: must not be empty or placeholder
if [[ -n "${ALCHEMY_API_KEY:-}" && "${ALCHEMY_API_KEY}" != "your-alchemy-api-key-here" ]]; then
  pass "ALCHEMY_API_KEY is set ✓"
else
  fail "ALCHEMY_API_KEY is empty or still a placeholder value"
fi

# DATABASE_URL: must not be empty or placeholder
if [[ -n "${DATABASE_URL:-}" && "${DATABASE_URL}" != *"password@localhost"* ]]; then
  pass "DATABASE_URL is set ✓"
else
  fail "DATABASE_URL is empty or still using default placeholder credentials"
fi

# ── Check 2: PM2 processes ───────────────────────────────
step "Check 2: PM2 processes"

if ! command -v pm2 &>/dev/null; then
  fail "pm2 not found in PATH — is it installed? (npm install -g pm2)"
else
  PM2_JSON=$(pm2 jlist 2>/dev/null || echo "[]")

  check_pm2_process() {
    local name="$1"
    local status="unknown"

    if command -v jq &>/dev/null; then
      status=$(echo "$PM2_JSON" | jq -r \
        --arg name "$name" \
        '.[] | select(.name == $name) | .pm2_env.status // "unknown"' \
        2>/dev/null | head -1)
      [[ -z "$status" ]] && status="not_found"
    elif command -v python3 &>/dev/null; then
      status=$(echo "$PM2_JSON" | python3 -c "
import sys, json
procs = json.load(sys.stdin)
for p in procs:
    if p.get('name') == '$name':
        print(p.get('pm2_env', {}).get('status', 'unknown'))
        sys.exit(0)
print('not_found')
" 2>/dev/null || echo "unknown")
    else
      warn "Neither jq nor python3 found — cannot parse PM2 JSON for process '$name'"
      return
    fi

    case "$status" in
      online)
        pass "PM2 process '$name' is online ✓" ;;
      not_found)
        fail "PM2 process '$name' not found — run: pm2 reload ecosystem.config.js" ;;
      *)
        fail "PM2 process '$name' status is '$status' (expected 'online')" ;;
    esac
  }

  check_pm2_process "x402-server"
  check_pm2_process "devio-ml-inference"
  check_pm2_process "devio-social-engine" 2>/dev/null || warn "devio-social-engine process not found (optional)"
fi

# ── Check 3: x402 server health ──────────────────────────
step "Check 3: x402 server health (port 4020)"

HEALTH_RESPONSE=$(curl -s --max-time 10 http://localhost:4020/health 2>/dev/null || echo "")
if [[ -n "$HEALTH_RESPONSE" ]]; then
  pass "x402 server responded to /health ✓"
  echo "    Response: $HEALTH_RESPONSE"
else
  fail "x402 server did not respond on http://localhost:4020/health"
fi

# ── Check 4: x402 gated endpoint returns 402 ─────────────
step "Check 4: x402 payment gate (expecting HTTP 402)"

HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 \
  http://localhost:4020/api/hub-data 2>/dev/null || echo "000")

if [[ "$HTTP_CODE" == "402" ]]; then
  pass "GET /api/hub-data returned HTTP 402 (payment required) ✓"
else
  fail "GET /api/hub-data returned HTTP $HTTP_CODE (expected 402) — payment gate may be misconfigured"
fi

# ── Check 5: ML server health ────────────────────────────
step "Check 5: ML inference server health (port 5050)"

ML_RESPONSE=$(curl -s --max-time 10 http://localhost:5050/health 2>/dev/null || echo "")
if [[ -n "$ML_RESPONSE" ]]; then
  pass "ML inference server responded to /health ✓"
  echo "    Response: $ML_RESPONSE"
else
  fail "ML inference server did not respond on http://localhost:5050/health"
fi

# ── Check 6: Nginx proxy ─────────────────────────────────
step "Check 6: Nginx reverse proxy (api.d0xeddev.com)"

NGINX_CODE=$(curl -sf --max-time 15 https://api.d0xeddev.com/health \
  -o /dev/null -w "%{http_code}" 2>/dev/null || echo "000")

if [[ "$NGINX_CODE" == "200" ]]; then
  pass "Nginx proxy https://api.d0xeddev.com/health returned 200 ✓"
elif [[ "$NGINX_CODE" == "000" ]]; then
  warn "Could not reach https://api.d0xeddev.com from this machine (DNS/network may not resolve internally)"
else
  fail "Nginx proxy returned HTTP $NGINX_CODE (expected 200)"
fi

# ── Check 7: Basescan contract verification ──────────────
step "Check 7: Basescan contract verification (Hardhat)"

CONTRACTS_DIR="$REPO_ROOT/devio-contracts"

if [[ ! -d "$CONTRACTS_DIR" ]]; then
  warn "devio-contracts/ not found — skipping Basescan verification"
elif ! command -v node &>/dev/null; then
  warn "node not found in PATH — skipping Basescan verification"
elif [[ -z "${BASESCAN_API_KEY:-}" ]]; then
  warn "BASESCAN_API_KEY not set — skipping Basescan verification (set it in .env to enable)"
else
  (
    cd "$CONTRACTS_DIR"
    if [[ ! -d node_modules ]]; then
      echo "    Installing devio-contracts dependencies..."
      npm ci --silent 2>&1 | tail -5
    fi
    echo "    Running: npx hardhat run scripts/verify-contracts.js --network base"
    if npx hardhat run scripts/verify-contracts.js --network base 2>&1; then
      pass "Basescan contract verification completed ✓"
    else
      fail "Basescan contract verification failed — check output above for details"
    fi
  )
fi

# ── Summary ───────────────────────────────────────────────
echo ""
echo -e "${BOLD}${CYAN}╔════════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║           Verification Summary             ║${NC}"
echo -e "${BOLD}${CYAN}╚════════════════════════════════════════════╝${NC}"
echo ""

TOTAL_FAILS=${#FAILURES[@]}
TOTAL_WARNS=${#WARNINGS[@]}

if [[ $TOTAL_WARNS -gt 0 ]]; then
  echo -e "  ${YELLOW}Warnings (${TOTAL_WARNS}):${NC}"
  for w in "${WARNINGS[@]}"; do
    echo -e "    ${YELLOW}⚠${NC}  $w"
  done
  echo ""
fi

if [[ $TOTAL_FAILS -eq 0 ]]; then
  echo -e "  ${GREEN}${BOLD}✅ ALL CHECKS PASSED — mainnet deployment looks good!${NC}"
  echo ""
  echo -e "  ${GREEN}Next steps:${NC}"
  echo "    • Monitor logs: pm2 logs"
  echo "    • Check revenue: https://d0xeddev.com/revenue"
  echo "    • Check contracts: https://basescan.org"
  echo "    • Flip SOCIAL_DRY_RUN=false when content quality is verified"
  echo "    • Flip FLYWHEEL_DRY_RUN=false to enable live token burns"
else
  echo -e "  ${RED}${BOLD}❌ ${TOTAL_FAILS} CHECK(S) FAILED:${NC}"
  for f in "${FAILURES[@]}"; do
    echo -e "    ${RED}✗${NC}  $f"
  done
  echo ""
  echo -e "  ${YELLOW}Fix the issues above, then re-run: ./scripts/verify-mainnet.sh${NC}"
  exit 1
fi
