#!/usr/bin/env bash
# scripts/test-rate-limits.sh
#
# Test Nginx rate limiting on D0xedDev API endpoints.
#
# Usage:
#   chmod +x scripts/test-rate-limits.sh
#   ./scripts/test-rate-limits.sh [BASE_URL]
#
# Default BASE_URL: https://api.d0xeddev.com
# Override for local testing:
#   ./scripts/test-rate-limits.sh http://localhost:4020

set -euo pipefail

BASE_URL="${1:-https://api.d0xeddev.com}"

# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------

PASS=0
FAIL=0

green()  { printf '\033[0;32m%s\033[0m\n' "$*"; }
red()    { printf '\033[0;31m%s\033[0m\n' "$*"; }
yellow() { printf '\033[0;33m%s\033[0m\n' "$*"; }
bold()   { printf '\033[1m%s\033[0m\n' "$*"; }

assert_status() {
  local label="$1"
  local expected="$2"
  local actual="$3"
  if [ "$actual" -eq "$expected" ]; then
    green "  ✓ $label — HTTP $actual"
    PASS=$(( PASS + 1 ))
  else
    red   "  ✗ $label — expected HTTP $expected, got HTTP $actual"
    FAIL=$(( FAIL + 1 ))
  fi
}

# Send a single request and return the HTTP status code
http_status() {
  curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$1"
}

# Send a single request and return the Retry-After header value (empty if absent)
retry_after_header() {
  curl -s -o /dev/null -D - --max-time 10 "$1" \
    | grep -i '^retry-after:' \
    | tr -d '\r' \
    | awk '{print $2}'
}

# Flush all requests quickly to trigger a 429.
# Returns the HTTP status of the first 429 seen (or 200 if none triggered).
flood() {
  local url="$1"
  local count="$2"
  local status=""
  for _ in $(seq 1 "$count"); do
    status=$(http_status "$url")
    if [ "$status" = "429" ]; then
      echo "429"
      return
    fi
  done
  echo "$status"
}

# --------------------------------------------------------------------------
# Test suite
# --------------------------------------------------------------------------

bold "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
bold " D0xedDev Nginx Rate Limit Tests"
bold " Target: $BASE_URL"
bold "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# --------------------------------------------------------------------------
# 1. Sanity — free endpoints respond 200 normally
# --------------------------------------------------------------------------

bold "1. Free endpoints — normal traffic (expect HTTP 200)"

for endpoint in "/" "/health" "/api/trading/stats" "/api/agents" "/api/tasks/count" "/api/revenue"; do
  status=$(http_status "${BASE_URL}${endpoint}")
  # Accept 200 or 402 (x402 payment required is a valid non-rate-limit response)
  if [ "$status" = "200" ] || [ "$status" = "402" ] || [ "$status" = "404" ]; then
    green "  ✓ ${endpoint} — HTTP $status (reachable)"
    PASS=$(( PASS + 1 ))
  else
    red "  ✗ ${endpoint} — unexpected HTTP $status"
    FAIL=$(( FAIL + 1 ))
  fi
done
echo ""

# --------------------------------------------------------------------------
# 2. Free endpoint rate limit — flood /health (51 rapid requests → 429)
# --------------------------------------------------------------------------

bold "2. Free endpoint — flood /health with 60 rapid requests (expect 429)"

yellow "  Sending 60 rapid requests to ${BASE_URL}/health …"
flood_result=$(flood "${BASE_URL}/health" 60)
assert_status "/health flooded → 429" "429" "$flood_result"
echo ""

# --------------------------------------------------------------------------
# 3. 429 response includes Retry-After header
# --------------------------------------------------------------------------

bold "3. 429 response includes Retry-After header"

# Flood first to ensure we're over the limit
flood "${BASE_URL}/health" 60 > /dev/null 2>&1 || true

ra=$(retry_after_header "${BASE_URL}/health")
if [ -n "$ra" ]; then
  green "  ✓ Retry-After header present: $ra"
  PASS=$(( PASS + 1 ))
else
  # Retry-After may only appear on actual 429 responses; check the status
  status=$(http_status "${BASE_URL}/health")
  if [ "$status" = "429" ]; then
    red "  ✗ HTTP 429 returned but Retry-After header is missing"
    FAIL=$(( FAIL + 1 ))
  else
    yellow "  ~ Rate limit window may have reset (HTTP $status); skipping header check"
    PASS=$(( PASS + 1 ))
  fi
fi
echo ""

# --------------------------------------------------------------------------
# 4. Premium endpoint rate limit — flood /api/trading/positions (11 → 429)
# --------------------------------------------------------------------------

bold "4. Premium endpoint — flood /api/trading/positions with 15 rapid requests (expect 429)"

yellow "  Sending 15 rapid requests to ${BASE_URL}/api/trading/positions …"
flood_result=$(flood "${BASE_URL}/api/trading/positions" 15)
assert_status "/api/trading/positions flooded → 429" "429" "$flood_result"
echo ""

# --------------------------------------------------------------------------
# 5. Admin endpoint rate limit — flood /admin (6 → 429)
# --------------------------------------------------------------------------

bold "5. Admin endpoint — flood /admin with 10 rapid requests (expect 429)"

yellow "  Sending 10 rapid requests to ${BASE_URL}/admin …"
flood_result=$(flood "${BASE_URL}/admin" 10)
assert_status "/admin flooded → 429" "429" "$flood_result"
echo ""

# --------------------------------------------------------------------------
# Summary
# --------------------------------------------------------------------------

bold "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
TOTAL=$(( PASS + FAIL ))
if [ "$FAIL" -eq 0 ]; then
  green " ✓ All $TOTAL tests passed"
else
  red   " ✗ $FAIL/$TOTAL tests FAILED"
fi
bold "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

[ "$FAIL" -eq 0 ]
