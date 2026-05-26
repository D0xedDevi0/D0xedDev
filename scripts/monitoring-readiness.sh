#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# D0xedDev Phase 29 — Monitoring Readiness Guardrail
# ═══════════════════════════════════════════════════════════
#
# Safety contract:
# - Read-only checks only.
# - No deploys, restarts, migrations, live posts, provider calls, or on-chain writes.
# - No .env edits or runtime flag flips.
# - No secret values printed; only presence/redacted summaries.
# - Temporary files stay in a private mktemp directory and are removed on exit.
#
# Usage:
#   bash scripts/monitoring-readiness.sh
#   MONITORING_STRICT=true bash scripts/monitoring-readiness.sh

set -euo pipefail

MONITORING_STRICT="${MONITORING_STRICT:-false}"
API_HEALTH_URL="${API_HEALTH_URL:-https://api.d0xeddev.com/health}"
API_SOCIAL_STATUS_URL="${API_SOCIAL_STATUS_URL:-https://api.d0xeddev.com/api/social/status}"
PUBLIC_SOCIAL_STATUS_URL="${PUBLIC_SOCIAL_STATUS_URL:-https://d0xeddev.com/api/social/status}"
FRONTEND_URL="${FRONTEND_URL:-https://www.d0xeddev.com}"
DATADOG_WORKFLOW="${DATADOG_WORKFLOW:-.github/workflows/datadog-synthetics.yml}"
UPTIME_WORKFLOW="${UPTIME_WORKFLOW:-.github/workflows/uptime-monitor.yml}"

PASS=0
WARN=0
FAIL=0
TMP_DIR=""

cleanup() {
  if [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT

is_true() {
  case "${1:-}" in
    true|TRUE|1|yes|YES|y|Y) return 0 ;;
    *) return 1 ;;
  esac
}

pass() {
  PASS=$((PASS + 1))
  printf '[PASS] %s\n' "$*"
}

warn() {
  WARN=$((WARN + 1))
  printf '[WARN] %s\n' "$*"
}

fail() {
  FAIL=$((FAIL + 1))
  printf '[FAIL] %s\n' "$*"
}

redact_value() {
  local value="${1:-}"
  if [[ -z "$value" ]]; then
    printf '<unset>'
  elif [[ ${#value} -le 8 ]]; then
    printf '***'
  else
    printf '%s***%s' "${value:0:4}" "${value: -4}"
  fi
}

require_file_contains() {
  local file="$1"
  local needle="$2"
  local label="$3"
  if [[ ! -f "$file" ]]; then
    fail "$label missing: $file"
    return
  fi
  if grep -Fq "$needle" "$file"; then
    pass "$label contains required marker"
  else
    fail "$label missing marker: $needle"
  fi
}

check_env_presence() {
  local key="$1"
  local label="$2"
  local value="${!key:-}"
  if [[ -n "$value" ]]; then
    pass "$label present (${key}=$(redact_value "$value"))"
  else
    if is_true "$MONITORING_STRICT"; then
      fail "$label missing (${key})"
    else
      warn "$label missing (${key}); required before production monitoring can be considered complete"
    fi
  fi
}

probe_json_endpoint() {
  local label="$1"
  local url="$2"
  local expected_key="$3"
  local body_file="$TMP_DIR/${label//[^A-Za-z0-9]/_}.json"
  local code_file="$TMP_DIR/${label//[^A-Za-z0-9]/_}.code"

  local curl_exit=0
  curl -fsSL --max-time 20 --connect-timeout 8 -o "$body_file" -w '%{http_code}' "$url" >"$code_file" || curl_exit=$?
  local code
  code=$(cat "$code_file")
  if [[ "$code" == 2* ]]; then
    if grep -Fq "$expected_key" "$body_file"; then
      pass "$label responds HTTP $code and includes $expected_key"
    else
      warn "$label responded HTTP $code but expected marker $expected_key was not found"
    fi
  else
    warn "$label responded HTTP $code for $url"
  fi
  if [[ "$curl_exit" -ne 0 && "$code" == "000" ]]; then
    warn "$label probe failed for $url (curl exit $curl_exit)"
  fi
}

probe_http_endpoint() {
  local label="$1"
  local url="$2"
  local code_file="$TMP_DIR/${label//[^A-Za-z0-9]/_}.code"
  local curl_exit=0
  curl -fsS -L --max-time 20 --connect-timeout 8 -o /dev/null -w '%{http_code}' "$url" >"$code_file" || curl_exit=$?
  local code
  code=$(cat "$code_file")
  if [[ "$code" == 2* ]]; then
    pass "$label responds HTTP $code"
  else
    warn "$label responded HTTP $code for $url"
  fi
  if [[ "$curl_exit" -ne 0 && "$code" == "000" ]]; then
    warn "$label probe failed for $url (curl exit $curl_exit)"
  fi
}

TMP_DIR=$(mktemp -d)
chmod 700 "$TMP_DIR"

printf 'D0xedDev Monitoring Readiness Guardrail\n'
printf '  Started UTC:       %s\n' "$(date -u '+%Y-%m-%d %H:%M:%S')"
printf '  Strict mode:       %s\n' "$MONITORING_STRICT"
printf '  Temp directory:    %s\n' "$TMP_DIR"
printf '\nSafety contract: No deploys, restarts, migrations, live posts, provider calls, or on-chain writes. Read-only monitoring probes only.\n\n'

printf '== Workflow contracts ==\n'
require_file_contains "$DATADOG_WORKFLOW" 'DataDog/synthetics-ci-github-action' 'Datadog synthetics workflow'
require_file_contains "$DATADOG_WORKFLOW" 'secrets.DD_API_KEY' 'Datadog synthetics workflow'
require_file_contains "$DATADOG_WORKFLOW" 'secrets.DD_APP_KEY' 'Datadog synthetics workflow'
require_file_contains "$UPTIME_WORKFLOW" 'https://api.d0xeddev.com/health' 'Uptime workflow'
require_file_contains "$UPTIME_WORKFLOW" 'https://www.d0xeddev.com' 'Uptime workflow'

printf '\n== Secret/env presence (redacted) ==\n'
check_env_presence 'DD_API_KEY' 'Datadog API key'
check_env_presence 'DD_APP_KEY' 'Datadog app key'
check_env_presence 'SENTRY_DSN_FRONTEND' 'Sentry frontend/server DSN'
check_env_presence 'NEXT_PUBLIC_SENTRY_DSN_FRONTEND' 'Sentry browser DSN'
check_env_presence 'PM2_PUBLIC_KEY' 'PM2 public monitoring key'
check_env_presence 'PM2_SECRET_KEY' 'PM2 secret monitoring key'

printf '\n== Public read-only probes ==\n'
probe_json_endpoint 'API health' "$API_HEALTH_URL" 'status'
probe_json_endpoint 'API social status' "$API_SOCIAL_STATUS_URL" 'status'
probe_json_endpoint 'Public social status' "$PUBLIC_SOCIAL_STATUS_URL" 'status'
probe_http_endpoint 'Frontend' "$FRONTEND_URL"

printf '\n== Summary ==\n'
printf 'PASS=%d WARN=%d FAIL=%d\n' "$PASS" "$WARN" "$FAIL"
if [[ "$FAIL" -gt 0 ]]; then
  printf 'Monitoring readiness FAILED. Resolve failed checks before claiming Phase 29 monitoring complete.\n'
  exit 1
fi
if [[ "$WARN" -gt 0 ]]; then
  printf 'Monitoring readiness PASSED with warnings. Strict mode will fail until credentials/runtime wiring are present.\n'
  if is_true "$MONITORING_STRICT"; then
    exit 1
  fi
else
  printf 'Monitoring readiness PASSED.\n'
fi
