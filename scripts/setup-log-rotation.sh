#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# D0xedDev Agent Hub — PM2 Log Rotation Setup
# ═══════════════════════════════════════════════════════════
#
# Installs and configures the pm2-logrotate module with:
#   - Max log size: 10 MB
#   - Retain last 10 rotated files
#   - Gzip compression
#   - Daily rotation (midnight)
#
# Usage:
#   bash scripts/setup-log-rotation.sh
#
# Run once after PM2 is installed. Safe to re-run (idempotent).

set -euo pipefail

# ── Colours ──────────────────────────────────────────────
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

info()    { echo -e "${CYAN}[INFO]${NC}  $*"; }
success() { echo -e "${GREEN}[OK]${NC}    $*"; }
warn()    { echo -e "${YELLOW}[WARN]${NC}  $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*" >&2; }
step()    { echo -e "\n${BOLD}${CYAN}▶ $*${NC}"; }

# ── Preflight ─────────────────────────────────────────────

step "Checking prerequisites"

if ! command -v pm2 &>/dev/null; then
  error "pm2 not found. Install globally first: npm install -g pm2"
  exit 1
fi
success "pm2 found: $(pm2 --version 2>/dev/null | head -1)"

# ── Install pm2-logrotate ─────────────────────────────────

step "Installing pm2-logrotate module"

if pm2 list 2>/dev/null | grep -q 'pm2-logrotate'; then
  warn "pm2-logrotate is already installed — reconfiguring"
else
  pm2 install pm2-logrotate
  success "pm2-logrotate installed"
fi

# ── Configure ─────────────────────────────────────────────

step "Configuring log rotation"

info "Max log file size: 10M"
pm2 set pm2-logrotate:max_size 10M

info "Retain last 10 rotated files"
pm2 set pm2-logrotate:retain 10

info "Enable gzip compression"
pm2 set pm2-logrotate:compress true

info "Date format: YYYY-MM-DD_HH-mm-ss"
pm2 set pm2-logrotate:dateFormat YYYY-MM-DD_HH-mm-ss

info "Rotation interval: daily at midnight"
pm2 set pm2-logrotate:rotateInterval '0 0 * * *'

info "Worker interval: check every 30 seconds"
pm2 set pm2-logrotate:workerInterval 30

info "Rotate on module start: true"
pm2 set pm2-logrotate:rotateModule true

# ── Verify ────────────────────────────────────────────────

step "Verifying configuration"

pm2 conf pm2-logrotate 2>/dev/null || true

success "Log rotation configured successfully"

# ── Summary ───────────────────────────────────────────────

echo ""
echo -e "${BOLD}${GREEN}╔══════════════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${GREEN}║  PM2 Log Rotation Setup Complete                 ║${NC}"
echo -e "${BOLD}${GREEN}╚══════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "  Log directory:   ${CYAN}./logs/pm2/${NC}"
echo -e "  Max size:        ${CYAN}10 MB per file${NC}"
echo -e "  Retained files:  ${CYAN}10 per process${NC}"
echo -e "  Compression:     ${CYAN}gzip enabled${NC}"
echo -e "  Rotation:        ${CYAN}daily at midnight${NC}"
echo ""
info "To check rotation status: pm2 conf pm2-logrotate"
info "To flush logs now:        pm2 flush"
info "To trigger rotation now:  pm2 trigger pm2-logrotate rotate"
echo ""
