#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# D0xedDev Agent Hub — Post-Deploy Verification Script
# ═══════════════════════════════════════════════════════════
#
# Runs comprehensive health checks after every deployment.
# Can be executed locally on the VPS or from CI.
#
# Usage:
#   ./scripts/verify-deploy.sh                      # coloured interactive output
#   ./scripts/verify-deploy.sh --json               # machine-readable JSON
#   ./scripts/verify-deploy.sh --expected-sha <SHA> # also validate git commit
#
# Exit codes:
#   0 — all checks passed (or warnings only)
#   1 — one or more CRITICAL checks failed
#   2 — only warnings (no critical failures)

set -uo pipefail

# ── Configuration ─────────────────────────────────────────
X402_PORT="${X402_PORT:-4020}"
ML_PORT="${ML_PORT:-5050}"
API_DOMAIN="${API_DOMAIN:-api.d0xeddev.com}"
SSL_WARN_DAYS="${SSL_WARN_DAYS:-30}"
DISK_WARN_PCT="${DISK_WARN_PCT:-20}"
MEM_WARN_PCT="${MEM_WARN_PCT:-85}"
PM2_RESTART_THRESHOLD=5   # restarts in last hour to flag a restart loop
EXPECTED_SHA=""
JSON_OUTPUT=false

# ── Argument parsing ──────────────────────────────────────
while [[ $# -gt 0 ]]; do
  case "$1" in
    --json)           JSON_OUTPUT=true; shift ;;
    --expected-sha)   EXPECTED_SHA="${2:-}"; shift 2 ;;
    *) shift ;;
  esac
done

# ── Colour helpers (suppressed in JSON mode) ──────────────
if [[ "$JSON_OUTPUT" == "false" ]] && [[ -t 1 ]]; then
  GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'
  CYAN='\033[0;36m';  BOLD='\033[1m';      NC='\033[0m'
else
  GREEN=''; YELLOW=''; RED=''; CYAN=''; BOLD=''; NC=''
fi

# ── Result tracking ───────────────────────────────────────
declare -a RESULTS=()   # JSON objects per check
CRITICAL_FAILURES=0
WARNING_COUNT=0
PASS_COUNT=0
STARTED_AT="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"

# ── record_result <name> <status: pass|fail|warn> <message> ──
record_result() {
  local name="$1" status="$2" message="$3"
  RESULTS+=("{\"check\":\"${name}\",\"status\":\"${status}\",\"message\":$(printf '%s' "$message" | jq -Rs .)}")
  if [[ "$JSON_OUTPUT" == "false" ]]; then
    case "$status" in
      pass) echo -e "  ${GREEN}✅${NC}  $message"; PASS_COUNT=$(( PASS_COUNT + 1 )) ;;
      warn) echo -e "  ${YELLOW}⚠️ ${NC}  $message"; WARNING_COUNT=$(( WARNING_COUNT + 1 )) ;;
      fail) echo -e "  ${RED}❌${NC}  $message"; CRITICAL_FAILURES=$(( CRITICAL_FAILURES + 1 )) ;;
    esac
  else
    case "$status" in
      pass) PASS_COUNT=$(( PASS_COUNT + 1 )) ;;
      warn) WARNING_COUNT=$(( WARNING_COUNT + 1 )) ;;
      fail) CRITICAL_FAILURES=$(( CRITICAL_FAILURES + 1 )) ;;
    esac
  fi
}

section() {
  [[ "$JSON_OUTPUT" == "false" ]] && echo -e "\n${BOLD}${CYAN}$*${NC}"
}

# ── Banner ────────────────────────────────────────────────
if [[ "$JSON_OUTPUT" == "false" ]]; then
  echo ""
  echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════╗${NC}"
  echo -e "${BOLD}${CYAN}║  D0xedDev — Post-Deploy Verification     ║${NC}"
  echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════╝${NC}"
  echo "  Started: $STARTED_AT"
  echo ""
fi

# ═══════════════════════════════════════════════════════════
# Check 1 — Process Health (PM2)
# ═══════════════════════════════════════════════════════════
section "1. Process Health (PM2)"

CRITICAL_PROCS=("x402-server" "ml-server")

if ! command -v pm2 &>/dev/null; then
  record_result "pm2_available" "warn" "pm2 not found — skipping process checks"
else
  for proc in "${CRITICAL_PROCS[@]}"; do
    proc_info=$(pm2 jlist 2>/dev/null | node --input-type=module --eval "
      let raw = '';
      process.stdin.on('data', d => raw += d);
      process.stdin.on('end', () => {
        try {
          const list = JSON.parse(raw);
          const p = list.find(p => p.name === '${proc}');
          if (!p) { console.log('not_found:0'); return; }
          console.log(p.pm2_env.status + ':' + (p.pm2_env.unstable_restarts || 0));
        } catch { console.log('parse_error:0'); }
      });
    " 2>/dev/null || echo "pm2_error:0")

    proc_st="${proc_info%%:*}"
    restarts="${proc_info##*:}"

    if [[ "$proc_st" == "online" ]]; then
      if [[ "$restarts" -ge "$PM2_RESTART_THRESHOLD" ]]; then
        record_result "pm2_${proc}" "warn" "Process '${proc}' online but has ${restarts} restarts (possible restart loop)"
      else
        record_result "pm2_${proc}" "pass" "Process '${proc}' online (restarts: ${restarts})"
      fi
    elif [[ "$proc_st" == "not_found" ]]; then
      record_result "pm2_${proc}" "fail" "Process '${proc}' not found — run: pm2 start ecosystem.config.js"
    else
      record_result "pm2_${proc}" "fail" "Process '${proc}' status: ${proc_st}"
    fi
  done
fi

# ═══════════════════════════════════════════════════════════
# Check 2 — HTTP Health endpoints
# ═══════════════════════════════════════════════════════════
section "2. HTTP Health Endpoints"

if health_body=$(curl -sf --max-time 10 "http://localhost:${X402_PORT}/health" 2>/dev/null); then
  if echo "$health_body" | grep -q '"status"'; then
    record_result "x402_health" "pass" "x402 server /health OK (port ${X402_PORT})"
  else
    record_result "x402_health" "warn" "x402 /health responded but body looks unexpected: ${health_body}"
  fi
else
  record_result "x402_health" "fail" "x402 server /health not responding on port ${X402_PORT}"
fi

if ml_body=$(curl -sf --max-time 10 "http://localhost:${ML_PORT}/health" 2>/dev/null); then
  record_result "ml_health" "pass" "ML server /health OK (port ${ML_PORT})"
else
  record_result "ml_health" "warn" "ML server not responding on port ${ML_PORT} (may still be starting)"
fi

# ═══════════════════════════════════════════════════════════
# Check 3 — API Smoke Test (GET / on x402 server)
# ═══════════════════════════════════════════════════════════
section "3. API Smoke Test"

if root_body=$(curl -sf --max-time 10 "http://localhost:${X402_PORT}/" 2>/dev/null); then
  if echo "$root_body" | grep -qE '"network"|"version"|"endpoints"'; then
    record_result "api_root" "pass" "x402 server GET / returns expected JSON network config"
  else
    record_result "api_root" "warn" "x402 GET / responded but missing expected fields: ${root_body:0:200}"
  fi
else
  record_result "api_root" "fail" "x402 server GET / not responding on port ${X402_PORT}"
fi

# ═══════════════════════════════════════════════════════════
# Check 4 — Database Connectivity
# ═══════════════════════════════════════════════════════════
section "4. Database Connectivity"

if [[ -z "${DATABASE_URL:-}" ]]; then
  record_result "database" "fail" "DATABASE_URL not set"
elif ! command -v npx &>/dev/null; then
  record_result "database" "warn" "npx not available — skipping DB check"
else
  SCHEMA_PATH=""
  if [[ -f "devio-x402-server/prisma/schema.prisma" ]]; then
    SCHEMA_PATH="devio-x402-server/prisma/schema.prisma"
  fi

  if [[ -n "$SCHEMA_PATH" ]]; then
    if (cd devio-x402-server && npx prisma db execute \
        --schema="prisma/schema.prisma" \
        --stdin <<< "SELECT 1;" ) &>/dev/null 2>&1; then
      record_result "database" "pass" "Postgres connection OK"
    else
      record_result "database" "fail" "Postgres connection failed — check DATABASE_URL"
    fi
  else
    record_result "database" "warn" "Prisma schema not found — skipping DB check"
  fi
fi

# ═══════════════════════════════════════════════════════════
# Check 5 — Git SHA Match
# ═══════════════════════════════════════════════════════════
section "5. Git SHA Verification"

CURRENT_SHA=$(git rev-parse HEAD 2>/dev/null || echo "unknown")
if [[ -n "$EXPECTED_SHA" ]]; then
  if [[ "$CURRENT_SHA" == "$EXPECTED_SHA" ]]; then
    record_result "git_sha" "pass" "Git SHA matches expected: ${CURRENT_SHA:0:12}"
  else
    record_result "git_sha" "fail" "SHA mismatch — expected ${EXPECTED_SHA:0:12}, got ${CURRENT_SHA:0:12}"
  fi
else
  record_result "git_sha" "pass" "Deployed commit: ${CURRENT_SHA:0:12} (no expected SHA provided)"
fi

# ═══════════════════════════════════════════════════════════
# Check 6 — Port Binding
# ═══════════════════════════════════════════════════════════
section "6. Port Binding"

if command -v ss &>/dev/null; then
  if ss -tlnp 2>/dev/null | grep -q ":${X402_PORT}"; then
    record_result "port_x402" "pass" "Port ${X402_PORT} is listening"
  else
    record_result "port_x402" "fail" "Port ${X402_PORT} is NOT listening"
  fi
  if ss -tlnp 2>/dev/null | grep -q ":${ML_PORT}"; then
    record_result "port_ml" "pass" "Port ${ML_PORT} is listening"
  else
    record_result "port_ml" "warn" "Port ${ML_PORT} is NOT listening (ML server may be stopped)"
  fi
elif command -v netstat &>/dev/null; then
  if netstat -tlnp 2>/dev/null | grep -q ":${X402_PORT}"; then
    record_result "port_x402" "pass" "Port ${X402_PORT} is listening"
  else
    record_result "port_x402" "fail" "Port ${X402_PORT} is NOT listening"
  fi
else
  record_result "port_binding" "warn" "ss/netstat not available — skipping port checks"
fi

# ═══════════════════════════════════════════════════════════
# Check 7 — Nginx Status
# ═══════════════════════════════════════════════════════════
section "7. Nginx Status"

if ! command -v nginx &>/dev/null; then
  record_result "nginx" "warn" "nginx not found — skipping"
elif systemctl is-active --quiet nginx 2>/dev/null || service nginx status &>/dev/null 2>/dev/null; then
  record_result "nginx" "pass" "Nginx service is active"
  if nginx -t 2>/dev/null; then
    record_result "nginx_config" "pass" "Nginx config syntax OK"
  else
    record_result "nginx_config" "fail" "Nginx config has syntax errors — run: sudo nginx -t"
  fi
else
  record_result "nginx" "fail" "Nginx is not running — run: sudo systemctl start nginx"
fi

# ═══════════════════════════════════════════════════════════
# Check 8 — SSL Certificate Expiry
# ═══════════════════════════════════════════════════════════
section "8. SSL Certificate"

if ! command -v openssl &>/dev/null; then
  record_result "ssl" "warn" "openssl not available — skipping SSL check"
else
  cert_expiry=$(echo | timeout 5 openssl s_client \
    -connect "${API_DOMAIN}:443" -servername "${API_DOMAIN}" 2>/dev/null \
    | openssl x509 -noout -enddate 2>/dev/null \
    | cut -d= -f2 || echo "")

  if [[ -z "$cert_expiry" ]]; then
    record_result "ssl" "warn" "Could not retrieve SSL cert for ${API_DOMAIN} (may not be reachable in CI)"
  else
    expiry_epoch=$(date -d "$cert_expiry" +%s 2>/dev/null || echo 0)
    now_epoch=$(date +%s)
    days_left=$(( (expiry_epoch - now_epoch) / 86400 ))

    if [[ "$days_left" -le 0 ]]; then
      record_result "ssl" "fail" "SSL certificate has EXPIRED (was: ${cert_expiry})"
    elif [[ "$days_left" -le "$SSL_WARN_DAYS" ]]; then
      record_result "ssl" "warn" "SSL cert expires in ${days_left} days — renew soon (${cert_expiry})"
    else
      record_result "ssl" "pass" "SSL cert valid for ${days_left} more days (expires: ${cert_expiry})"
    fi
  fi
fi

# ═══════════════════════════════════════════════════════════
# Check 9 — Disk Space
# ═══════════════════════════════════════════════════════════
section "9. Disk Space"

for partition in / /data; do
  if df "$partition" &>/dev/null 2>&1; then
    used_pct=$(df "$partition" | awk 'NR==2 {print int($5)}' 2>/dev/null || echo 0)
    free_pct=$(( 100 - used_pct ))
    if [[ "$free_pct" -ge "$DISK_WARN_PCT" ]]; then
      record_result "disk_${partition//\//_}" "pass" "Disk ${partition}: ${free_pct}% free (${used_pct}% used)"
    else
      record_result "disk_${partition//\//_}" "warn" "Low disk on ${partition}: only ${free_pct}% free — clean up logs"
    fi
  fi
done

# ═══════════════════════════════════════════════════════════
# Check 10 — Memory Usage
# ═══════════════════════════════════════════════════════════
section "10. Memory Usage"

if command -v free &>/dev/null; then
  mem_used_pct=$(free | awk 'NR==2 {printf "%.0f", ($3/$2)*100}' 2>/dev/null || echo 0)
  if [[ "$mem_used_pct" -ge "$MEM_WARN_PCT" ]]; then
    record_result "memory" "warn" "High memory usage: ${mem_used_pct}% (threshold: ${MEM_WARN_PCT}%)"
  else
    record_result "memory" "pass" "Memory usage OK: ${mem_used_pct}%"
  fi
else
  record_result "memory" "warn" "free command not available — skipping memory check"
fi

# ═══════════════════════════════════════════════════════════
# Check 11 — PM2 Log Errors
# ═══════════════════════════════════════════════════════════
section "11. PM2 Error Logs"

PM2_LOG_DIR="./logs/pm2"
CRITICAL_PATTERNS="(FATAL|uncaughtException|unhandledRejection|EADDRINUSE|Cannot find module)"

if [[ -d "$PM2_LOG_DIR" ]]; then
  for log_file in "${PM2_LOG_DIR}"/*-error.log; do
    if [[ -f "$log_file" ]]; then
      log_name=$(basename "$log_file")
      recent_errors=$(tail -50 "$log_file" 2>/dev/null | grep -cE "$CRITICAL_PATTERNS" || true)
      if [[ "$recent_errors" -gt 0 ]]; then
        record_result "log_${log_name%%-error.log}" "warn" "${log_name}: ${recent_errors} critical error pattern(s) in last 50 lines"
      else
        record_result "log_${log_name%%-error.log}" "pass" "${log_name}: no critical errors in last 50 lines"
      fi
    fi
  done
else
  record_result "pm2_logs" "warn" "PM2 log directory not found: ${PM2_LOG_DIR}"
fi

# ═══════════════════════════════════════════════════════════
# Check 12 — Sentry Release / GIT_COMMIT_SHA
# ═══════════════════════════════════════════════════════════
section "12. Sentry Release Tracking"

DEPLOYED_SHA="${GIT_COMMIT_SHA:-}"
if [[ -z "$DEPLOYED_SHA" ]]; then
  record_result "sentry_sha" "warn" "GIT_COMMIT_SHA env var not set — Sentry release tracking disabled"
elif [[ "$DEPLOYED_SHA" == "$CURRENT_SHA" ]]; then
  record_result "sentry_sha" "pass" "GIT_COMMIT_SHA matches HEAD: ${DEPLOYED_SHA:0:12}"
else
  record_result "sentry_sha" "warn" "GIT_COMMIT_SHA (${DEPLOYED_SHA:0:12}) != HEAD (${CURRENT_SHA:0:12})"
fi

# ═══════════════════════════════════════════════════════════
# Output
# ═══════════════════════════════════════════════════════════
FINISHED_AT="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"

if [[ "$JSON_OUTPUT" == "true" ]]; then
  # Build JSON array
  results_json="["
  for i in "${!RESULTS[@]}"; do
    [[ $i -gt 0 ]] && results_json+=","
    results_json+="${RESULTS[$i]}"
  done
  results_json+="]"

  if [[ "$CRITICAL_FAILURES" -gt 0 ]]; then
    overall="fail"
  elif [[ "$WARNING_COUNT" -gt 0 ]]; then
    overall="warn"
  else
    overall="pass"
  fi

  # Requires jq — fall back to manual construction if unavailable
  if command -v jq &>/dev/null; then
    echo "{
  \"overall\": \"${overall}\",
  \"summary\": {
    \"passed\": ${PASS_COUNT},
    \"warnings\": ${WARNING_COUNT},
    \"failed\": ${CRITICAL_FAILURES}
  },
  \"commit\": \"${CURRENT_SHA}\",
  \"started_at\": \"${STARTED_AT}\",
  \"finished_at\": \"${FINISHED_AT}\",
  \"checks\": ${results_json}
}" | jq .
  else
    echo "{\"overall\":\"${overall}\",\"summary\":{\"passed\":${PASS_COUNT},\"warnings\":${WARNING_COUNT},\"failed\":${CRITICAL_FAILURES}},\"commit\":\"${CURRENT_SHA}\",\"started_at\":\"${STARTED_AT}\",\"finished_at\":\"${FINISHED_AT}\",\"checks\":${results_json}}"
  fi
else
  echo ""
  echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════╗${NC}"
  echo -e "${BOLD}${CYAN}║         Verification Summary             ║${NC}"
  echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════╝${NC}"
  echo "  Finished: $FINISHED_AT"
  echo "  Commit:   ${CURRENT_SHA:0:12}"
  printf "  Passed:   %s  Warnings: %s  Failed: %s\n" "$PASS_COUNT" "$WARNING_COUNT" "$CRITICAL_FAILURES"
  echo ""

  if [[ "$CRITICAL_FAILURES" -gt 0 ]]; then
    echo -e "  ${RED}${BOLD}❌ Verification FAILED — ${CRITICAL_FAILURES} critical check(s) failed${NC}"
    echo -e "  ${RED}Fix the issues above before routing traffic.${NC}"
    echo ""
    exit 1
  elif [[ "$WARNING_COUNT" -gt 0 ]]; then
    echo -e "  ${YELLOW}${BOLD}⚠️  Verification PASSED with ${WARNING_COUNT} warning(s) — review above${NC}"
    echo ""
    exit 2
  else
    echo -e "  ${GREEN}${BOLD}✅ All ${PASS_COUNT} checks passed${NC}"
    echo ""
    exit 0
  fi
fi

# Exit codes for JSON mode
if [[ "$CRITICAL_FAILURES" -gt 0 ]]; then
  exit 1
elif [[ "$WARNING_COUNT" -gt 0 ]]; then
  exit 2
fi
exit 0
