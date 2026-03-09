#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# D0xedDev Agent Hub — Contract Verification Script
# ═══════════════════════════════════════════════════════════
#
# Usage:
#   ./scripts/verify-contracts.sh <deployment-manifest.json>
#   ./scripts/verify-contracts.sh deployments/mainnet-20250101.json
#
# Takes a deployment manifest JSON as input (produced by deploy-all.js
# or deploy-mainnet.sh) and runs `npx hardhat verify` for each contract.
#
# Outputs Basescan URLs for each verified contract.
# Requires BASESCAN_API_KEY in .env or environment.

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

# ── Paths ─────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CONTRACTS_DIR="$REPO_ROOT/devio-contracts"
cd "$REPO_ROOT"

# ── Check usage ───────────────────────────────────────────
if [[ $# -lt 1 ]]; then
  echo -e "${BOLD}Usage:${NC} $0 <deployment-manifest.json>"
  echo ""
  echo "Example:"
  echo "  $0 deployments/mainnet-20250101.json"
  echo "  $0 deployments/all-base-2025-01-01T12-00-00.json"
  exit 1
fi

MANIFEST_FILE="$1"
if [[ ! -f "$MANIFEST_FILE" ]]; then
  error "Manifest file not found: $MANIFEST_FILE"
  exit 1
fi

# ── Source .env ───────────────────────────────────────────
if [[ -f "$REPO_ROOT/.env" ]]; then
  # shellcheck disable=SC1091
  set -o allexport; source "$REPO_ROOT/.env"; set +o allexport
fi

if [[ -z "${BASESCAN_API_KEY:-}" ]]; then
  error "BASESCAN_API_KEY not set. Add it to .env or export it before running this script."
  exit 1
fi

# ── Check jq or python3 ───────────────────────────────────
if command -v jq &>/dev/null; then
  JSON_PARSER="jq"
elif command -v python3 &>/dev/null; then
  JSON_PARSER="python3"
else
  error "Neither jq nor python3 found. Install one to parse the manifest."
  exit 1
fi

# ── JSON helpers ──────────────────────────────────────────
json_get() {
  local file="$1" key="$2"
  if [[ "$JSON_PARSER" == "jq" ]]; then
    jq -r "$key" "$file" 2>/dev/null || echo ""
  else
    python3 -c "
import json, sys
with open('$file') as f:
    d = json.load(f)
parts = '$key'.lstrip('.').split('.')
v = d
for p in parts:
    if isinstance(v, dict) and p in v:
        v = v[p]
    else:
        v = None
        break
print(v if v is not None else '')
" 2>/dev/null || echo ""
  fi
}

# ── Parse manifest ────────────────────────────────────────
NETWORK=$(json_get "$MANIFEST_FILE" '.network')
CHAIN_ID=$(json_get "$MANIFEST_FILE" '.chainId')
DEPLOYED_AT=$(json_get "$MANIFEST_FILE" '.deployedAt')

if [[ -z "$NETWORK" ]]; then
  error "Could not parse network from manifest."
  exit 1
fi

echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║  D0xedDev — Basescan Contract Verification   ║${NC}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════════╝${NC}"
echo "  Manifest:   $MANIFEST_FILE"
echo "  Network:    $NETWORK (chain ${CHAIN_ID})"
echo "  Deployed:   $DEPLOYED_AT"
echo ""

# Track results
VERIFIED=()
FAILED=()
SKIPPED=()

# ── Basescan base URL ─────────────────────────────────────
if [[ "$NETWORK" == "base" ]]; then
  SCAN_URL="https://basescan.org"
elif [[ "$NETWORK" == "base-sepolia" ]]; then
  SCAN_URL="https://sepolia.basescan.org"
else
  SCAN_URL="https://basescan.org"
fi

# ── Helper: verify one contract ───────────────────────────
verify_contract() {
  local name="$1"
  local address="$2"
  shift 2
  local args=("$@")

  if [[ -z "$address" || "$address" == "0x0000000000000000000000000000000000000000" || "$address" == "null" ]]; then
    warn "$name — address not set, skipping."
    SKIPPED+=("$name")
    return
  fi

  info "Verifying $name at ${address}..."
  if (cd "$CONTRACTS_DIR" && \
      BASESCAN_API_KEY="${BASESCAN_API_KEY}" \
      npx hardhat verify --network "$NETWORK" "$address" "${args[@]}" 2>&1); then
    success "$name verified ✓"
    info "  ${SCAN_URL}/address/${address}#code"
    VERIFIED+=("$name: $address")
  else
    warn "$name verification failed (may already be verified, or check constructor args)"
    FAILED+=("$name: $address")
  fi
}

# ── Check Hardhat deps ────────────────────────────────────
if [[ ! -d "$CONTRACTS_DIR/node_modules" ]]; then
  warn "devio-contracts/node_modules missing — installing..."
  (cd "$CONTRACTS_DIR" && npm ci)
fi

# ── Extract addresses from manifest ──────────────────────
DEVIO_ADDR=$(json_get "$MANIFEST_FILE"         '.contracts.DEVIO.address')
GOVERNOR_ADDR=$(json_get "$MANIFEST_FILE"      '.contracts.DevioGovernor.address')
TIMELOCK_ADDR=$(json_get "$MANIFEST_FILE"      '.contracts.DevioTimelock.address')
STAKING_ADDR=$(json_get "$MANIFEST_FILE"       '.contracts.DevioStaking.address')
FLYWHEEL_ADDR=$(json_get "$MANIFEST_FILE"      '.contracts.DevioFlywheel.address')
ANCHOR_ADDR=$(json_get "$MANIFEST_FILE"        '.contracts.HandoffAnchor.address')

# Deployer address (needed as constructor arg for DEVIO token)
DEPLOYER_ADDR=$(json_get "$MANIFEST_FILE" '.deployer')

step "Verifying contracts on ${NETWORK}..."

# DEVIO Token (constructor: initialOwner)
if [[ -n "$DEPLOYER_ADDR" && "$DEPLOYER_ADDR" != "null" ]]; then
  verify_contract "DEVIO" "$DEVIO_ADDR" "$DEPLOYER_ADDR"
else
  verify_contract "DEVIO" "$DEVIO_ADDR"
fi

# DevioTimelock (constructor: minDelay=172800, proposers=[], executors=[], admin=deployer)
if [[ -n "$DEPLOYER_ADDR" && "$DEPLOYER_ADDR" != "null" ]]; then
  verify_contract "DevioTimelock" "$TIMELOCK_ADDR" "172800" "[]" "[]" "$DEPLOYER_ADDR"
else
  verify_contract "DevioTimelock" "$TIMELOCK_ADDR"
fi

# DevioGovernor (constructor: devioToken, timelockAddress)
verify_contract "DevioGovernor" "$GOVERNOR_ADDR" "$DEVIO_ADDR" "$TIMELOCK_ADDR"

# DevioStaking (constructor: devioToken)
verify_contract "DevioStaking" "$STAKING_ADDR" "$DEVIO_ADDR"

# DevioFlywheel (optional — skipped if address is zero)
if [[ -n "$FLYWHEEL_ADDR" && "$FLYWHEEL_ADDR" != "0x0000000000000000000000000000000000000000" && "$FLYWHEEL_ADDR" != "null" ]]; then
  warn "DevioFlywheel verification requires constructor args (devioToken, usdc, router, factory, burnBps)."
  warn "Run manually: npx hardhat verify --network ${NETWORK} ${FLYWHEEL_ADDR} <args>"
  SKIPPED+=("DevioFlywheel: $FLYWHEEL_ADDR (manual args required)")
fi

# HandoffAnchor (optional)
if [[ -n "$ANCHOR_ADDR" && "$ANCHOR_ADDR" != "0x0000000000000000000000000000000000000000" && "$ANCHOR_ADDR" != "null" ]]; then
  if [[ -n "$DEPLOYER_ADDR" && "$DEPLOYER_ADDR" != "null" ]]; then
    verify_contract "HandoffAnchor" "$ANCHOR_ADDR" "$DEPLOYER_ADDR"
  else
    verify_contract "HandoffAnchor" "$ANCHOR_ADDR"
  fi
fi

# ── Summary ────────────────────────────────────────────────
echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║       Verification Summary                   ║${NC}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════════╝${NC}"

if [[ ${#VERIFIED[@]} -gt 0 ]]; then
  echo -e "  ${GREEN}✅ Verified (${#VERIFIED[@]}):${NC}"
  for v in "${VERIFIED[@]}"; do
    echo "     $v"
    echo "     ${SCAN_URL}/address/$(echo "$v" | awk -F': ' '{print $2}')#code"
  done
fi

if [[ ${#SKIPPED[@]} -gt 0 ]]; then
  echo -e "  ${YELLOW}⏭️  Skipped (${#SKIPPED[@]}):${NC}"
  for s in "${SKIPPED[@]}"; do
    echo "     $s"
  done
fi

if [[ ${#FAILED[@]} -gt 0 ]]; then
  echo -e "  ${YELLOW}⚠️  Failed/Already verified (${#FAILED[@]}):${NC}"
  for f in "${FAILED[@]}"; do
    echo "     $f"
  done
fi

echo ""
if [[ ${#FAILED[@]} -gt 0 ]]; then
  echo -e "  ${YELLOW}Some verifications failed. Check if they are already verified on Basescan.${NC}"
  exit 0
else
  echo -e "  ${GREEN}${BOLD}✅ All available contracts processed${NC}"
fi
echo ""
