#!/usr/bin/env bash
# scripts/validate-deploy.sh
#
# Post-deploy production environment validation for D0xedDev Agent Hub.
# Run this on the VPS after every deployment to verify all services are healthy.
#
# Usage:
#   chmod +x scripts/validate-deploy.sh
#   ./scripts/validate-deploy.sh
#
# Exit codes:
#   0 — all checks passed
#   1 — one or more checks failed

set -euo pipefail

# ─── Configuration ────────────────────────────────────────────────────────────

EXPRESS_PORT="${EXPRESS_PORT:-4020}"
ML_PORT="${ML_PORT:-5001}"
API_DOMAIN="${API_DOMAIN:-api.d0xeddev.com}"
SSL_WARN_DAYS="${SSL_WARN_DAYS:-7}"
DISK_WARN_PCT="${DISK_WARN_PCT:-10}"

PASS=0
FAIL=0
WARN=0

# ─── Helpers ──────────────────────────────────────────────────────────────────

BLUE='\033[0;34m'
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[0;33m'
BOLD='\033[1m'
RESET='\033[0m'

green()  { printf "${GREEN}%s${RESET}\n"  "$*"; }
red()    { printf "${RED}%s${RESET}\n"    "$*"; }
yellow() { printf "${YELLOW}%s${RESET}\n" "$*"; }
bold()   { printf "${BOLD}%s${RESET}\n"   "$*"; }
header() { printf "\n${BOLD}${BLUE}%s${RESET}\n" "$*"; }

pass() {
  PASS=$(( PASS + 1 ))
  green "  ✅  $*"
}

fail() {
  FAIL=$(( FAIL + 1 ))
  red   "  ❌  $*"
}

warn() {
  WARN=$(( WARN + 1 ))
  yellow "  ⚠️   $*"
}

# ─── Banner ───────────────────────────────────────────────────────────────────

printf "\n${BOLD}${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}\n"
printf "${BOLD}${BLUE} D0xedDev Production Deploy Validator${RESET}\n"
printf "${BLUE} $(date -u '+%Y-%m-%d %H:%M:%S UTC')${RESET}\n"
printf "${BOLD}${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}\n"

# ─── 1. Required environment variables ───────────────────────────────────────

header "1. Environment Variables"

REQUIRED_VARS=(
  "X402_PAYMENT_ADDRESS"
  "ALCHEMY_API_KEY"
  "DATABASE_URL"
  "CDP_JWT_API_KEY_NAME"
  "CDP_JWT_API_KEY_SECRET"
)

for var in "${REQUIRED_VARS[@]}"; do
  if [ -n "${!var:-}" ]; then
    pass "$var is set"
  else
    fail "$var is NOT set — payments/DB will fail"
  fi
done

# ─── 2. PM2 processes ────────────────────────────────────────────────────────

header "2. PM2 Processes"

if command -v pm2 &>/dev/null; then
  for proc in "x402-server" "ml-server"; do
    status=$(pm2 jlist 2>/dev/null | node --input-type=module --eval "
      import { createRequire } from 'module';
      let raw = '';
      process.stdin.on('data', d => raw += d);
      process.stdin.on('end', () => {
        try {
          const list = JSON.parse(raw);
          const p = list.find(p => p.name === '${proc}');
          console.log(p ? p.pm2_env.status : 'not_found');
        } catch { console.log('parse_error'); }
      });
    " 2>/dev/null || echo 'pm2_error')
    if [ "$status" = "online" ]; then
      pass "PM2 process '${proc}' is online"
    elif [ "$status" = "not_found" ]; then
      fail "PM2 process '${proc}' not found — run: pm2 start ecosystem.config.js"
    else
      fail "PM2 process '${proc}' status: $status"
    fi
  done
else
  warn "pm2 not found — skipping process checks (install: npm i -g pm2)"
fi

# ─── 3. Express server health ────────────────────────────────────────────────

header "3. Express Server (port ${EXPRESS_PORT})"

if health_body=$(curl -sf --max-time 5 "http://localhost:${EXPRESS_PORT}/health" 2>/dev/null); then
  if echo "$health_body" | grep -q '"status"'; then
    pass "Express server responds on port ${EXPRESS_PORT}"
  else
    warn "Express responds but health body looks unexpected: ${health_body}"
  fi
else
  fail "Express server not responding on port ${EXPRESS_PORT}"
fi

# ─── 4. ML server health ─────────────────────────────────────────────────────

header "4. ML Server (port ${ML_PORT})"

if ml_body=$(curl -sf --max-time 5 "http://localhost:${ML_PORT}/health" 2>/dev/null); then
  pass "ML server responds on port ${ML_PORT}"
  if echo "$ml_body" | grep -q '"status"'; then
    pass "ML health body looks valid"
  fi
else
  warn "ML server not responding on port ${ML_PORT} — inference endpoints will fail"
fi

# ─── 5. Nginx / Reverse proxy ────────────────────────────────────────────────

header "5. Nginx / Reverse Proxy (${API_DOMAIN})"

if command -v nginx &>/dev/null; then
  if nginx -t 2>/dev/null; then
    pass "Nginx config is valid"
  else
    fail "Nginx config test failed — run: sudo nginx -t"
  fi

  if systemctl is-active --quiet nginx 2>/dev/null; then
    pass "Nginx service is active"
  elif service nginx status &>/dev/null; then
    pass "Nginx service is running"
  else
    fail "Nginx is not running"
  fi
else
  warn "nginx command not found — skipping Nginx checks"
fi

if proxy_body=$(curl -sf --max-time 10 "https://${API_DOMAIN}/health" 2>/dev/null); then
  pass "HTTPS proxy ${API_DOMAIN}/health responds"
else
  warn "HTTPS proxy ${API_DOMAIN}/health not reachable (may be expected in non-prod)"
fi

# ─── 6. SSL certificate ──────────────────────────────────────────────────────

header "6. SSL Certificate"

if command -v openssl &>/dev/null; then
  cert_expiry=$(echo | timeout 5 openssl s_client -connect "${API_DOMAIN}:443" -servername "${API_DOMAIN}" 2>/dev/null \
    | openssl x509 -noout -enddate 2>/dev/null \
    | cut -d= -f2 || echo "")

  if [ -n "$cert_expiry" ]; then
    # Convert expiry to epoch (GNU date on Linux; perl fallback for macOS/BSD)
    # openssl outputs e.g. "Jan 15 23:59:59 2026 GMT"
    expiry_epoch=$(date -d "$cert_expiry" +%s 2>/dev/null \
      || perl -e 'use POSIX qw(mktime); use Time::Local; my @t = localtime(0);
                  my %m=(Jan=>0,Feb=>1,Mar=>2,Apr=>3,May=>4,Jun=>5,Jul=>6,Aug=>7,Sep=>8,Oct=>9,Nov=>10,Dec=>11);
                  my ($mn,$d,$time,$y,$tz)=split(/\s+/,"'"$cert_expiry"'");
                  my ($H,$M,$S)=split(/:/,$time);
                  print timegm($S,$M,$H,$d,$m{$mn},$y-1900),"\n";' 2>/dev/null \
      || echo 0)
    now_epoch=$(date +%s)
    days_left=$(( (expiry_epoch - now_epoch) / 86400 ))

    if [ "$days_left" -gt "$SSL_WARN_DAYS" ]; then
      pass "SSL certificate valid for ${days_left} more days (expires: ${cert_expiry})"
    elif [ "$days_left" -gt 0 ]; then
      warn "SSL certificate expires in ${days_left} days — renew soon (expires: ${cert_expiry})"
    else
      fail "SSL certificate has EXPIRED (expired: ${cert_expiry})"
    fi
  else
    warn "Could not retrieve SSL certificate info for ${API_DOMAIN}"
  fi
else
  warn "openssl not available — skipping SSL check"
fi

# ─── 7. Database connectivity ────────────────────────────────────────────────

header "7. Database Connectivity"

if [ -n "${DATABASE_URL:-}" ]; then
  if command -v npx &>/dev/null; then
    db_dir=$(find . -name "schema.prisma" -path "*/devio-x402-server/*" 2>/dev/null | head -1 | xargs dirname 2>/dev/null || echo "")
    if [ -n "$db_dir" ]; then
      schema_path="${db_dir}/schema.prisma"
      if npx prisma db execute \
           --schema="$schema_path" \
           --stdin <<< "SELECT 1;" &>/dev/null 2>&1; then
        pass "Postgres connection successful"
      else
        fail "Postgres connection failed — check DATABASE_URL and network access"
      fi
    else
      warn "Prisma schema not found — skipping DB check"
    fi
  else
    warn "npx not available — skipping Prisma DB check"
  fi
else
  fail "DATABASE_URL not set — skipping DB check (already flagged above)"
fi

# ─── 8. Disk space ───────────────────────────────────────────────────────────

header "8. Disk Space"

disk_pct=$(df / | awk 'NR==2 {print int($5)}' 2>/dev/null || echo 0)
disk_free=$(( 100 - disk_pct ))

if [ "$disk_free" -ge "$DISK_WARN_PCT" ]; then
  pass "Disk space OK — ${disk_free}% free (${disk_pct}% used)"
else
  warn "Low disk space — only ${disk_free}% free! Clean up logs or increase volume"
fi

# ─── 9. E2E smoke test ───────────────────────────────────────────────────────

header "9. E2E Smoke Test"

if command -v npx &>/dev/null && [ -f "scripts/smoke-test.ts" ]; then
  if npx tsx scripts/smoke-test.ts "http://localhost:${EXPRESS_PORT}"; then
    pass "E2E smoke tests all passed"
  else
    fail "E2E smoke tests had failures — see output above"
  fi
else
  warn "npx/tsx or scripts/smoke-test.ts not found — skipping E2E smoke test"
fi

# ─── Summary ─────────────────────────────────────────────────────────────────

printf "\n${BOLD}${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}\n"

if [ "$FAIL" -eq 0 ] && [ "$WARN" -eq 0 ]; then
  printf "${BOLD}${GREEN} ✅  Deploy validation PASSED — ${PASS} checks passed${RESET}\n"
elif [ "$FAIL" -eq 0 ]; then
  printf "${BOLD}${YELLOW} ⚠️   Deploy validation PASSED with warnings — ${PASS} passed, ${WARN} warnings${RESET}\n"
  printf "${YELLOW} Review warnings above before handling production traffic.${RESET}\n"
else
  printf "${BOLD}${RED} ❌  Deploy validation FAILED — ${PASS} passed, ${WARN} warnings, ${FAIL} failed${RESET}\n"
  printf "${RED} Fix the failures above before routing production traffic.${RESET}\n"
fi

printf "${BOLD}${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}\n\n"

[ "$FAIL" -eq 0 ]
