#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# D0xedDev Agent Hub — Step 5 Dry-Run Go-Live Rehearsal
# ═══════════════════════════════════════════════════════════
#
# Purpose:
#   Exercise the go-live checklist without deploying, restarting services,
#   flipping live-write flags, or exposing secret values.
#
# Usage:
#   ./scripts/go-live-rehearsal.sh
#   API_ORIGIN=https://api.d0xeddev.com ./scripts/go-live-rehearsal.sh
#
# Exit codes:
#   0 — no hard blockers found
#   1 — one or more blockers found

set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

PASS=0
WARN=0
FAIL=0
BLOCKERS=()
WARNINGS=()

pass() {
  PASS=$((PASS + 1))
  echo -e "  ${GREEN}[PASS]${NC}  $*"
}

warn() {
  WARN=$((WARN + 1))
  WARNINGS+=("$*")
  echo -e "  ${YELLOW}[WARN]${NC}  $*"
}

fail() {
  FAIL=$((FAIL + 1))
  BLOCKERS+=("$*")
  echo -e "  ${RED}[FAIL]${NC}  $*"
}

info() {
  echo -e "  ${CYAN}[INFO]${NC}  $*"
}

step() {
  echo ""
  echo -e "${BOLD}${CYAN}▶ $*${NC}"
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

API_ORIGIN="${API_ORIGIN:-https://api.d0xeddev.com}"
API_HOST="${API_ORIGIN#http://}"
API_HOST="${API_HOST#https://}"
API_HOST="${API_HOST%%/*}"
API_HOST="${API_HOST%%:*}"
FRONTEND_ORIGIN="${FRONTEND_ORIGIN:-https://d0xeddev.com}"
EXPECTED_BRANCH="${EXPECTED_BRANCH:-main}"
LOG_DIR="${LOG_DIR:-logs/rehearsal}"
mkdir -p "$LOG_DIR"
LOG_FILE="$LOG_DIR/go-live-rehearsal-$(date -u +%Y%m%d-%H%M%S).log"
TMP_DIR="$(mktemp -d)"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT
exec > >(tee -a "$LOG_FILE") 2>&1

echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║  D0xedDev — Dry-Run Go-Live Rehearsal       ║${NC}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════════╝${NC}"
echo "  Started UTC: $(date -u '+%Y-%m-%d %H:%M:%S')"
echo "  Repo:        $REPO_ROOT"
echo "  API origin:  $API_ORIGIN"
echo "  Frontend:    $FRONTEND_ORIGIN"
echo "  Log:         $LOG_FILE"
echo ""
echo -e "${YELLOW}Safety contract:${NC} no deploy, no PM2 restart, no DB migration, no live social posts, no on-chain burns."

run_optional() {
  local label="$1"
  shift
  info "Running: $label"
  if "$@"; then
    pass "$label passed"
  else
    fail "$label failed"
  fi
}

normalize_env_value() {
  local value="$1"
  value="${value//$'\r'/}"
  value="$(printf '%s' "$value" | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//')"
  if [[ "${#value}" -ge 2 ]]; then
    if [[ "$value" == \"*\" && "$value" == *\" ]]; then
      value="${value:1:${#value}-2}"
    elif [[ "$value" == \'*\' && "$value" == *\' ]]; then
      value="${value:1:${#value}-2}"
    fi
  fi
  printf '%s' "$value"
}

http_code() {
  local url="$1"
  curl -sS -o "$TMP_DIR/body" -w "%{http_code}" --max-time 15 "$url" 2>"$TMP_DIR/curl.err" || true
}

step "1. Source control readiness"
if command -v git >/dev/null 2>&1 && git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  branch="$(git branch --show-current 2>/dev/null || echo unknown)"
  head="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
  pass "git repo detected at commit $head"
  if [[ "$branch" == "$EXPECTED_BRANCH" ]]; then
    pass "branch is $EXPECTED_BRANCH"
  else
    warn "branch is '$branch' (expected '$EXPECTED_BRANCH' for real go-live execution)"
  fi
  if git diff --quiet && git diff --cached --quiet; then
    pass "working tree has no tracked modifications"
  else
    warn "working tree has tracked modifications; real deploy.sh would abort before git pull"
  fi
else
  fail "not inside a git worktree"
fi

step "2. Static script syntax gates"
run_optional "go-live.sh bash syntax" bash -n scripts/go-live.sh
run_optional "deploy.sh bash syntax" bash -n scripts/deploy.sh
run_optional "env-check.sh bash syntax" bash -n scripts/env-check.sh
run_optional "verify-mainnet.sh bash syntax" bash -n scripts/verify-mainnet.sh
run_optional "validate-deploy.sh bash syntax" bash -n scripts/validate-deploy.sh
run_optional "smoke-test.ts TypeScript parse" npx --no-install tsx scripts/smoke-test.ts --help

step "3. Non-mutating env and dry-run gate inspection"
ENV_CANDIDATES=(".env" "devio-x402-server/.env")
FOUND_ENV=false
for env_file in "${ENV_CANDIDATES[@]}"; do
  if [[ -f "$env_file" ]]; then
    FOUND_ENV=true
    pass "$env_file exists (values redacted)"
    value=""
    if grep -qE "^VISUAL_MEDIA_PROVIDER_APPROVED=" "$env_file"; then
      value="$(grep -E "^VISUAL_MEDIA_PROVIDER_APPROVED=" "$env_file" | tail -1 | cut -d= -f2-)"
      value="$(normalize_env_value "$value")"
    fi
    if [[ "VISUAL_MEDIA_PROVIDER_APPROVED=${value:-}" == "VISUAL_MEDIA_PROVIDER_APPROVED=APPROVE VISUAL GENERATION" ]]; then
      fail "VISUAL_MEDIA_PROVIDER_APPROVED is live-approved in $env_file; rehearsal requires paid-provider approval gates closed"
    fi
    for key in X402_NETWORK NEXT_PUBLIC_API_URL SOCIAL_DRY_RUN FLYWHEEL_DRY_RUN FARCASTER_DRY_RUN MOLTBOOK_DRY_RUN VISUAL_MEDIA_PROVIDER_CALLS_ENABLED SOCIAL_LIVE_POSTING_APPROVED; do
      if grep -qE "^${key}=" "$env_file"; then
        value="$(grep -E "^${key}=" "$env_file" | tail -1 | cut -d= -f2-)"
        value="$(normalize_env_value "$value")"
        case "$key=$value" in
          SOCIAL_DRY_RUN=false|FLYWHEEL_DRY_RUN=false|FARCASTER_DRY_RUN=false|MOLTBOOK_DRY_RUN=false|VISUAL_MEDIA_PROVIDER_CALLS_ENABLED=true|SOCIAL_LIVE_POSTING_APPROVED=APPROVE\ EXECUTION)
            fail "$key is live-enabled in $env_file; rehearsal requires dry-run/approval gates closed"
            ;;
          X402_NETWORK=mainnet)
            pass "$key is set for mainnet in $env_file"
            ;;
          NEXT_PUBLIC_API_URL=*)
            pass "$key is present in $env_file (value redacted)"
            ;;
          *)
            pass "$key gate is not live-enabled in $env_file"
            ;;
        esac
      else
        warn "$key not present in $env_file"
      fi
    done
  fi
done
if [[ "$FOUND_ENV" == "false" ]]; then
  warn "no .env files found; env-check.sh will fail on the VPS unless production env is provisioned"
fi

step "4. Public frontend probe"
frontend_code="$(curl -sSIL --max-time 20 "$FRONTEND_ORIGIN" -o "$TMP_DIR/frontend.headers" -w "%{http_code}" 2>"$TMP_DIR/frontend.err" || true)"
if [[ "$frontend_code" =~ ^(200|301|302|307|308)$ ]]; then
  pass "$FRONTEND_ORIGIN returned HTTP $frontend_code"
else
  warn "$FRONTEND_ORIGIN returned HTTP ${frontend_code:-000}; inspect public frontend before go-live"
fi

step "5. Public API TLS and health probe"
if command -v openssl >/dev/null 2>&1; then
  cert_text="$(echo | timeout 8 openssl s_client -connect "${API_HOST}:443" -servername "$API_HOST" 2>/dev/null | openssl x509 -noout -subject -issuer -ext subjectAltName 2>/dev/null || true)"
  if [[ -z "$cert_text" ]]; then
    fail "could not retrieve TLS certificate for $API_HOST"
  elif echo "$cert_text" | grep -qE "DNS:${API_HOST}([,[:space:]]|$)"; then
    pass "TLS certificate SAN includes $API_HOST"
  else
    fail "TLS certificate SAN does not include $API_HOST"
    echo "$cert_text" | sed 's/^/    cert: /'
  fi
else
  warn "openssl unavailable; skipping strict TLS certificate SAN inspection"
fi

health_body_file="$TMP_DIR/health.body"
health_code="$(curl -sS --max-time 20 "$API_ORIGIN/health" -o "$health_body_file" -w "%{http_code}" 2>"$TMP_DIR/health.err" || true)"
if [[ "$health_code" == "200" ]] && grep -q '"status"' "$health_body_file" 2>/dev/null; then
  pass "$API_ORIGIN/health returned HTTP 200 with JSON health status"
else
  fail "$API_ORIGIN/health did not return verified Express JSON health (HTTP ${health_code:-000})"
  if [[ -s "$health_body_file" ]]; then
    head -c 220 "$health_body_file" | sed 's/^/    body: /'
    echo ""
  fi
fi

step "6. Optional local service probes"
local_4020="$(curl -sS --max-time 5 http://localhost:4020/health -o "$TMP_DIR/local4020.body" -w "%{http_code}" 2>/dev/null || true)"
if [[ "$local_4020" == "200" ]] && grep -q '"status"' "$TMP_DIR/local4020.body" 2>/dev/null; then
  pass "localhost:4020 health responds with JSON"
else
  warn "localhost:4020 health not verified here (expected unless running on VPS/runtime host)"
fi

local_5050="$(curl -sS --max-time 5 http://localhost:5050/health -o "$TMP_DIR/local5050.body" -w "%{http_code}" 2>/dev/null || true)"
if [[ "$local_5050" == "200" ]]; then
  pass "localhost:5050 health responds"
else
  warn "localhost:5050 health not verified here (expected unless ML server is running)"
fi

step "7. Live-write activation rehearsal"
cat <<'PLAN'
  Rehearsed manual gates only — no flags were changed:
  - SOCIAL_DRY_RUN must remain true until content quality is approved.
  - FLYWHEEL_DRY_RUN must remain true until governance + contract/wallet checks pass.
  - FARCASTER_DRY_RUN and MOLTBOOK_DRY_RUN must remain true until platform approval.
  - VISUAL_MEDIA_PROVIDER_CALLS_ENABLED must remain false unless paid provider budget approval is explicit.
  - SOCIAL_LIVE_POSTING_APPROVED must not be set to APPROVE EXECUTION during rehearsal.
PLAN
pass "live activation stayed manual and dry-run-only"

step "8. Summary"
echo "  Passed:   $PASS"
echo "  Warnings: $WARN"
echo "  Failures: $FAIL"
echo "  Log:      $LOG_FILE"

if [[ ${#WARNINGS[@]} -gt 0 ]]; then
  echo ""
  echo -e "${YELLOW}${BOLD}Warnings:${NC}"
  for item in "${WARNINGS[@]}"; do
    echo -e "  ${YELLOW}⚠${NC} $item"
  done
fi

if [[ ${#BLOCKERS[@]} -gt 0 ]]; then
  echo ""
  echo -e "${RED}${BOLD}Blockers before real go-live:${NC}"
  for item in "${BLOCKERS[@]}"; do
    echo -e "  ${RED}✗${NC} $item"
  done
  echo ""
  echo -e "${RED}${BOLD}Dry-run rehearsal found blockers. Do not run live activation yet.${NC}"
  exit 1
fi

echo ""
echo -e "${GREEN}${BOLD}Dry-run rehearsal completed with no hard blockers.${NC}"
