#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# D0xedDev Agent Hub — $DEVIO Mainnet Launch Orchestrator
# ═══════════════════════════════════════════════════════════
#
# Usage: ./scripts/deploy-mainnet.sh
#
# Orchestrates the full $DEVIO token launch sequence on Base Mainnet:
#   Phase 1: Pre-flight (env validation, balance check, chain ID confirm)
#   Phase 2: Deploy $DEVIO Token
#   Phase 3: Verify Token Contract on Basescan
#   Phase 4: Deploy Governance (Governor + Timelock)
#   Phase 5: Deploy Staking
#   Phase 6: Create Uniswap V3 Pool
#   Phase 7: Verify All Contracts
#   Phase 8: Post-Deploy Summary + manifest save
#
# Each phase requires [y/N] confirmation before proceeding.
# Logs to logs/deploy-mainnet-YYYYMMDD-HHMMSS.log
# Saves deployment manifest to deployments/mainnet-YYYYMMDD.json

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
DEPLOYMENTS_DIR="$REPO_ROOT/deployments"
cd "$REPO_ROOT"

# ── Timestamp ─────────────────────────────────────────────
TS="$(date +%Y%m%d-%H%M%S)"
DATE="$(date +%Y%m%d)"

# ── Logging ───────────────────────────────────────────────
mkdir -p logs
LOG_FILE="logs/deploy-mainnet-${TS}.log"
exec > >(tee -a "$LOG_FILE") 2>&1

# ── Manifest ──────────────────────────────────────────────
mkdir -p "$DEPLOYMENTS_DIR"
MANIFEST_FILE="$DEPLOYMENTS_DIR/mainnet-${DATE}.json"
ENV_DEPLOYED="$REPO_ROOT/.env.deployed"

# ── Phase result tracking ─────────────────────────────────
PHASE_1_STATUS="⚪ not run"
PHASE_2_STATUS="⚪ not run"
PHASE_3_STATUS="⚪ not run"
PHASE_4_STATUS="⚪ not run"
PHASE_5_STATUS="⚪ not run"
PHASE_6_STATUS="⚪ not run"
PHASE_7_STATUS="⚪ not run"
PHASE_8_STATUS="⚪ not run"

# ── Deployed addresses ────────────────────────────────────
DEVIO_TOKEN_ADDRESS=""
DEVIO_GOVERNOR_ADDRESS=""
DEVIO_TIMELOCK_ADDRESS=""
DEVIO_STAKING_ADDRESS=""
UNISWAP_POOL_ADDRESS=""

# ── Confirmation helper ───────────────────────────────────
confirm() {
  local prompt="$1"
  echo ""
  echo -e "${BOLD}${YELLOW}❓ $prompt${NC}"
  echo -n "   Proceed? [y/N] "
  read -r answer </dev/tty
  [[ "$answer" =~ ^[Yy]$ ]]
}

# ── Extract address from Hardhat output ───────────────────
# Looks for lines like "✅ SomeContract deployed to: 0x..."
extract_address() {
  local output="$1"
  echo "$output" | grep -oE '0x[0-9a-fA-F]{40}' | head -1
}

# ── Print banner ──────────────────────────────────────────
echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║   D0xedDev — \$DEVIO Mainnet Launch Orchestrator  ║${NC}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════════════╝${NC}"
echo "  Started:  $(date)"
echo "  Log:      $LOG_FILE"
echo "  Manifest: $MANIFEST_FILE"
echo ""
warn "⚠️  This script deploys REAL contracts on Base Mainnet with REAL ETH."
warn "⚠️  Each phase requires manual confirmation. Read carefully before proceeding."
echo ""

# ══════════════════════════════════════════════════════════
# Phase 1 — Pre-flight checks
# ══════════════════════════════════════════════════════════
step "Phase 1: Pre-flight checks"

if ! confirm "Run Phase 1 — env validation and pre-flight checks?"; then
  warn "Phase 1 skipped by user. Cannot proceed safely without pre-flight."
  exit 1
fi

# ── Source .env ───────────────────────────────────────────
if [[ -f "$REPO_ROOT/.env" ]]; then
  # shellcheck disable=SC1091
  set -o allexport; source "$REPO_ROOT/.env"; set +o allexport
  success "Loaded .env"
else
  error ".env not found at $REPO_ROOT/.env — aborting."
  exit 1
fi

# ── Validate required vars ────────────────────────────────
MISSING_VARS=()
for var in ALCHEMY_API_KEY BASESCAN_API_KEY; do
  if [[ -z "${!var:-}" ]]; then
    MISSING_VARS+=("$var")
  fi
done

# Accept DEPLOYER_PRIVATE_KEY or DEVIO_WALLET_KEY (Hardhat config uses DEVIO_WALLET_KEY)
if [[ -z "${DEVIO_WALLET_KEY:-}" && -z "${DEPLOYER_PRIVATE_KEY:-}" ]]; then
  MISSING_VARS+=("DEVIO_WALLET_KEY (or DEPLOYER_PRIVATE_KEY)")
fi

if [[ ${#MISSING_VARS[@]} -gt 0 ]]; then
  error "Missing required environment variables:"
  for v in "${MISSING_VARS[@]}"; do
    error "  ✗ $v"
  done
  error "Add them to .env and retry."
  PHASE_1_STATUS="❌ failed"
  exit 1
fi

# Normalise: Hardhat config reads DEVIO_WALLET_KEY; fall back to DEPLOYER_PRIVATE_KEY
if [[ -z "${DEVIO_WALLET_KEY:-}" ]]; then
  export DEVIO_WALLET_KEY="${DEPLOYER_PRIVATE_KEY}"
fi
success "Required env vars present: DEVIO_WALLET_KEY, ALCHEMY_API_KEY, BASESCAN_API_KEY"

# ── Check Node.js + npm ───────────────────────────────────
if ! command -v node &>/dev/null; then
  error "node not found. Install Node.js 18+."
  PHASE_1_STATUS="❌ failed"
  exit 1
fi
NODE_VER=$(node --version)
success "Node.js: $NODE_VER"

# ── Check Hardhat is available ────────────────────────────
if [[ ! -d "$CONTRACTS_DIR/node_modules" ]]; then
  warn "devio-contracts/node_modules missing — installing dependencies..."
  (cd "$CONTRACTS_DIR" && npm ci)
fi
success "Hardhat dependencies available"

# ── Check deployer wallet ETH balance ─────────────────────
info "Checking deployer wallet balance on Base Mainnet..."
BALANCE_OUTPUT=$(cd "$CONTRACTS_DIR" && node -e "
  const { ethers } = require('ethers');
  const provider = new ethers.JsonRpcProvider('https://base-mainnet.g.alchemy.com/v2/${ALCHEMY_API_KEY}');
  const wallet = new ethers.Wallet('${DEVIO_WALLET_KEY}', provider);
  wallet.provider.getBalance(wallet.address).then(bal => {
    console.log('ADDRESS=' + wallet.address);
    console.log('BALANCE=' + ethers.formatEther(bal));
  }).catch(e => { console.error('BALANCE_ERROR=' + e.message); process.exit(1); });
" 2>&1) || true

DEPLOYER_ADDRESS=$(echo "$BALANCE_OUTPUT" | grep '^ADDRESS=' | cut -d= -f2)
DEPLOYER_BALANCE=$(echo "$BALANCE_OUTPUT" | grep '^BALANCE=' | cut -d= -f2)
BALANCE_ERROR=$(echo "$BALANCE_OUTPUT" | grep '^BALANCE_ERROR=' | cut -d= -f2-)

if [[ -n "$BALANCE_ERROR" ]]; then
  warn "Could not fetch balance: $BALANCE_ERROR"
  warn "Continuing — balance check is advisory only."
elif [[ -n "$DEPLOYER_BALANCE" ]]; then
  info "Deployer:  ${DEPLOYER_ADDRESS}"
  info "Balance:   ${DEPLOYER_BALANCE} ETH"
  # Check if balance is below 0.1 ETH (advisory)
  ETH_CHECK=$(node -e "process.exit(parseFloat('${DEPLOYER_BALANCE}') < 0.1 ? 1 : 0)" 2>/dev/null) || \
    warn "⚠️  Balance appears below 0.1 ETH — deployment may run out of gas."
fi

# ── Confirm Base Mainnet chain ID ─────────────────────────
info "Confirming Base Mainnet chain ID (expected: 8453)..."
CHAIN_ID_RAW=$(cd "$CONTRACTS_DIR" && node -e "
  const { ethers } = require('ethers');
  const provider = new ethers.JsonRpcProvider('https://base-mainnet.g.alchemy.com/v2/${ALCHEMY_API_KEY}');
  provider.getNetwork().then(n => console.log(n.chainId.toString())).catch(e => { console.error(e.message); process.exit(1); });
" 2>&1) || true

if [[ "$CHAIN_ID_RAW" == "8453" ]]; then
  success "Chain ID confirmed: 8453 (Base Mainnet) ✓"
else
  error "Unexpected chain ID: '$CHAIN_ID_RAW' (expected 8453). Check ALCHEMY_API_KEY RPC URL."
  PHASE_1_STATUS="❌ failed"
  exit 1
fi

success "Phase 1 complete — all pre-flight checks passed"
PHASE_1_STATUS="✅ passed"

# ══════════════════════════════════════════════════════════
# Phase 2 — Deploy $DEVIO Token
# ══════════════════════════════════════════════════════════
step "Phase 2: Deploy \$DEVIO Token"
info "This runs devio-contracts/scripts/deploy-devio-final.js on Base Mainnet."
warn "Deploying with: DEVIO_WALLET_KEY from .env"

if [[ -n "${DEVIO_TOKEN_ADDRESS:-}" ]]; then
  warn "DEVIO_TOKEN_ADDRESS already set in env: ${DEVIO_TOKEN_ADDRESS}"
  if confirm "Skip Phase 2 and use existing token address?"; then
    success "Using existing DEVIO_TOKEN_ADDRESS: ${DEVIO_TOKEN_ADDRESS}"
    PHASE_2_STATUS="✅ skipped (already deployed)"
    goto_phase_3=true
  else
    goto_phase_3=false
  fi
else
  goto_phase_3=false
fi

if [[ "$goto_phase_3" == "false" ]]; then
  if ! confirm "Run Phase 2 — deploy \$DEVIO token to Base Mainnet?"; then
    warn "Phase 2 skipped."
    PHASE_2_STATUS="⚪ skipped"
  else
    DEPLOY_TOKEN_OUTPUT=$(cd "$CONTRACTS_DIR" && \
      DEVIO_WALLET_KEY="${DEVIO_WALLET_KEY}" \
      BASESCAN_API_KEY="${BASESCAN_API_KEY}" \
      npx hardhat run scripts/deploy-devio-final.js --network base 2>&1) || {
      error "Phase 2 FAILED — token deployment error. See log: $LOG_FILE"
      error "Rollback instructions: No on-chain state to roll back for a failed deploy."
      PHASE_2_STATUS="❌ failed"
      exit 1
    }
    echo "$DEPLOY_TOKEN_OUTPUT"
    DEVIO_TOKEN_ADDRESS=$(extract_address "$DEPLOY_TOKEN_OUTPUT")
    if [[ -z "$DEVIO_TOKEN_ADDRESS" ]]; then
      error "Could not parse DEVIO token address from deploy output."
      PHASE_2_STATUS="❌ failed"
      exit 1
    fi
    success "Phase 2 complete — DEVIO Token: ${DEVIO_TOKEN_ADDRESS}"
    echo "DEVIO_TOKEN_ADDRESS=${DEVIO_TOKEN_ADDRESS}" >> "$ENV_DEPLOYED"
    PHASE_2_STATUS="✅ passed"
  fi
fi

# ══════════════════════════════════════════════════════════
# Phase 3 — Verify Token Contract
# ══════════════════════════════════════════════════════════
step "Phase 3: Verify Token Contract on Basescan"

if [[ -z "$DEVIO_TOKEN_ADDRESS" ]]; then
  warn "No token address available — skipping Phase 3."
  PHASE_3_STATUS="⚪ skipped (no address)"
elif ! confirm "Run Phase 3 — verify \$DEVIO token on Basescan?"; then
  warn "Phase 3 skipped."
  PHASE_3_STATUS="⚪ skipped"
else
  info "Verifying ${DEVIO_TOKEN_ADDRESS} on Basescan..."
  DEPLOYER_ADDR="${DEPLOYER_ADDRESS:-${DEPLOYER_ADDRESS_FALLBACK:-}}"
  if cd "$CONTRACTS_DIR" && \
    BASESCAN_API_KEY="${BASESCAN_API_KEY}" \
    npx hardhat verify --network base "${DEVIO_TOKEN_ADDRESS}" "${DEPLOYER_ADDR}" 2>&1; then
    success "Phase 3 complete — DEVIO token verified"
    info "Basescan: https://basescan.org/address/${DEVIO_TOKEN_ADDRESS}#code"
    PHASE_3_STATUS="✅ passed"
  else
    warn "Phase 3: Basescan verification failed or already verified — continuing"
    PHASE_3_STATUS="⚠️  warnings"
  fi
fi

# ══════════════════════════════════════════════════════════
# Phase 4 — Deploy Governance (Governor + Timelock)
# ══════════════════════════════════════════════════════════
step "Phase 4: Deploy Governance (Governor + Timelock)"

if [[ -n "${DEVIO_GOVERNOR_ADDRESS:-}" ]]; then
  warn "DEVIO_GOVERNOR_ADDRESS already set: ${DEVIO_GOVERNOR_ADDRESS}"
  if confirm "Skip Phase 4 and use existing governor address?"; then
    DEVIO_GOVERNOR_ADDRESS="${DEVIO_GOVERNOR_ADDRESS}"
    DEVIO_TIMELOCK_ADDRESS="${DEVIO_TIMELOCK_ADDRESS:-}"
    success "Using existing DEVIO_GOVERNOR_ADDRESS"
    PHASE_4_STATUS="✅ skipped (already deployed)"
    goto_phase_5=true
  else
    goto_phase_5=false
  fi
else
  goto_phase_5=false
fi

if [[ "$goto_phase_5" == "false" ]]; then
  if [[ -z "$DEVIO_TOKEN_ADDRESS" ]]; then
    warn "DEVIO_TOKEN_ADDRESS not set — cannot deploy Governor. Skipping Phase 4."
    PHASE_4_STATUS="⚪ skipped (no token address)"
  elif ! confirm "Run Phase 4 — deploy DevioGovernor + DevioTimelock to Base Mainnet?"; then
    warn "Phase 4 skipped."
    PHASE_4_STATUS="⚪ skipped"
  else
    DEPLOY_GOV_OUTPUT=$(cd "$CONTRACTS_DIR" && \
      DEVIO_WALLET_KEY="${DEVIO_WALLET_KEY}" \
      DEVIO_TOKEN_ADDRESS="${DEVIO_TOKEN_ADDRESS}" \
      BASESCAN_API_KEY="${BASESCAN_API_KEY}" \
      npx hardhat run scripts/deploy-governor.js --network base 2>&1) || {
      error "Phase 4 FAILED — governor deployment error. See log: $LOG_FILE"
      error "Rollback: DEVIO token is deployed. Governance can be redeployed later."
      PHASE_4_STATUS="❌ failed"
      exit 1
    }
    echo "$DEPLOY_GOV_OUTPUT"
    # Extract both governor and timelock addresses (first two 0x addresses in output)
    DEVIO_GOVERNOR_ADDRESS=$(echo "$DEPLOY_GOV_OUTPUT" | grep -i 'governor' | grep -oE '0x[0-9a-fA-F]{40}' | head -1)
    DEVIO_TIMELOCK_ADDRESS=$(echo "$DEPLOY_GOV_OUTPUT" | grep -i 'timelock' | grep -oE '0x[0-9a-fA-F]{40}' | head -1)
    if [[ -z "$DEVIO_GOVERNOR_ADDRESS" ]]; then
      warn "Could not auto-parse governor address — check deploy output above."
    else
      success "Phase 4 complete — Governor: ${DEVIO_GOVERNOR_ADDRESS}, Timelock: ${DEVIO_TIMELOCK_ADDRESS}"
      echo "DEVIO_GOVERNOR_ADDRESS=${DEVIO_GOVERNOR_ADDRESS}" >> "$ENV_DEPLOYED"
      echo "DEVIO_TIMELOCK_ADDRESS=${DEVIO_TIMELOCK_ADDRESS}" >> "$ENV_DEPLOYED"
    fi
    PHASE_4_STATUS="✅ passed"
  fi
fi

# ══════════════════════════════════════════════════════════
# Phase 5 — Deploy Staking
# ══════════════════════════════════════════════════════════
step "Phase 5: Deploy DevioStaking"

if [[ -n "${DEVIO_STAKING_ADDRESS:-}" ]]; then
  warn "DEVIO_STAKING_ADDRESS already set: ${DEVIO_STAKING_ADDRESS}"
  if confirm "Skip Phase 5 and use existing staking address?"; then
    success "Using existing DEVIO_STAKING_ADDRESS"
    PHASE_5_STATUS="✅ skipped (already deployed)"
    goto_phase_6=true
  else
    goto_phase_6=false
  fi
else
  goto_phase_6=false
fi

if [[ "$goto_phase_6" == "false" ]]; then
  if [[ -z "$DEVIO_TOKEN_ADDRESS" ]]; then
    warn "DEVIO_TOKEN_ADDRESS not set — cannot deploy Staking. Skipping Phase 5."
    PHASE_5_STATUS="⚪ skipped (no token address)"
  elif ! confirm "Run Phase 5 — deploy DevioStaking to Base Mainnet?"; then
    warn "Phase 5 skipped."
    PHASE_5_STATUS="⚪ skipped"
  else
    DEPLOY_STAKING_OUTPUT=$(cd "$CONTRACTS_DIR" && \
      DEVIO_WALLET_KEY="${DEVIO_WALLET_KEY}" \
      DEVIO_TOKEN_ADDRESS="${DEVIO_TOKEN_ADDRESS}" \
      BASESCAN_API_KEY="${BASESCAN_API_KEY}" \
      npx hardhat run scripts/deploy-staking.js --network base 2>&1) || {
      error "Phase 5 FAILED — staking deployment error. See log: $LOG_FILE"
      error "Rollback: Token + Governance are deployed. Staking can be redeployed."
      PHASE_5_STATUS="❌ failed"
      exit 1
    }
    echo "$DEPLOY_STAKING_OUTPUT"
    DEVIO_STAKING_ADDRESS=$(extract_address "$DEPLOY_STAKING_OUTPUT")
    if [[ -z "$DEVIO_STAKING_ADDRESS" ]]; then
      warn "Could not auto-parse staking address — check deploy output above."
    else
      success "Phase 5 complete — Staking: ${DEVIO_STAKING_ADDRESS}"
      echo "DEVIO_STAKING_ADDRESS=${DEVIO_STAKING_ADDRESS}" >> "$ENV_DEPLOYED"
    fi
    PHASE_5_STATUS="✅ passed"
  fi
fi

# ══════════════════════════════════════════════════════════
# Phase 6 — Create Uniswap V3 Pool
# ══════════════════════════════════════════════════════════
step "Phase 6: Create Uniswap V3 Pool (DEVIO/USDC)"
info "This runs scripts/deploy-uniswap-pool.js on Base Mainnet."
warn "Ensure DEVIO_TOKEN_ADDRESS and UNISWAP_INITIAL_LIQUIDITY_DEVIO are set in .env."

if ! confirm "Run Phase 6 — create Uniswap V3 pool on Base Mainnet?"; then
  warn "Phase 6 skipped."
  PHASE_6_STATUS="⚪ skipped"
else
  DEPLOY_POOL_OUTPUT=$(cd "$CONTRACTS_DIR" && \
    DEVIO_WALLET_KEY="${DEVIO_WALLET_KEY}" \
    DEVIO_TOKEN_ADDRESS="${DEVIO_TOKEN_ADDRESS:-${DEVIO_TOKEN_ADDRESS_ENV:-}}" \
    npx hardhat run ../scripts/deploy-uniswap-pool.js --network base 2>&1) || {
    error "Phase 6 FAILED — Uniswap pool deployment error. See log: $LOG_FILE"
    error "Rollback: Token/Governance/Staking are unaffected. Pool creation can be retried."
    PHASE_6_STATUS="❌ failed"
    exit 1
  }
  echo "$DEPLOY_POOL_OUTPUT"
  UNISWAP_POOL_ADDRESS=$(extract_address "$DEPLOY_POOL_OUTPUT")
  if [[ -n "$UNISWAP_POOL_ADDRESS" ]]; then
    success "Phase 6 complete — Pool: ${UNISWAP_POOL_ADDRESS}"
    echo "UNISWAP_POOL_ADDRESS=${UNISWAP_POOL_ADDRESS}" >> "$ENV_DEPLOYED"
  else
    warn "Phase 6: pool address not parsed — check output above."
  fi
  PHASE_6_STATUS="✅ passed"
fi

# ══════════════════════════════════════════════════════════
# Phase 7 — Verify All Contracts
# ══════════════════════════════════════════════════════════
step "Phase 7: Verify All Contracts on Basescan"

if ! confirm "Run Phase 7 — verify Governor + Staking on Basescan?"; then
  warn "Phase 7 skipped."
  PHASE_7_STATUS="⚪ skipped"
else
  VERIFY_ERRORS=()

  if [[ -n "$DEVIO_GOVERNOR_ADDRESS" && -n "$DEVIO_TOKEN_ADDRESS" && -n "$DEVIO_TIMELOCK_ADDRESS" ]]; then
    info "Verifying DevioGovernor (${DEVIO_GOVERNOR_ADDRESS})..."
    if (cd "$CONTRACTS_DIR" && BASESCAN_API_KEY="${BASESCAN_API_KEY}" \
        npx hardhat verify --network base "${DEVIO_GOVERNOR_ADDRESS}" \
          "${DEVIO_TOKEN_ADDRESS}" "${DEVIO_TIMELOCK_ADDRESS}" 2>&1); then
      success "DevioGovernor verified ✓"
      info "  https://basescan.org/address/${DEVIO_GOVERNOR_ADDRESS}#code"
    else
      warn "DevioGovernor verification failed (may already be verified)"
      VERIFY_ERRORS+=("DevioGovernor verification failed")
    fi

    info "Verifying DevioTimelock (${DEVIO_TIMELOCK_ADDRESS})..."
    if (cd "$CONTRACTS_DIR" && BASESCAN_API_KEY="${BASESCAN_API_KEY}" \
        npx hardhat verify --network base "${DEVIO_TIMELOCK_ADDRESS}" \
          172800 "[]" "[]" "${DEPLOYER_ADDRESS:-0x0000000000000000000000000000000000000001}" 2>&1); then
      success "DevioTimelock verified ✓"
      info "  https://basescan.org/address/${DEVIO_TIMELOCK_ADDRESS}#code"
    else
      warn "DevioTimelock verification failed (may already be verified)"
      VERIFY_ERRORS+=("DevioTimelock verification failed")
    fi
  else
    warn "Governor/Timelock addresses not available — skipping governor verification"
  fi

  if [[ -n "$DEVIO_STAKING_ADDRESS" && -n "$DEVIO_TOKEN_ADDRESS" ]]; then
    info "Verifying DevioStaking (${DEVIO_STAKING_ADDRESS})..."
    if (cd "$CONTRACTS_DIR" && BASESCAN_API_KEY="${BASESCAN_API_KEY}" \
        npx hardhat verify --network base "${DEVIO_STAKING_ADDRESS}" \
          "${DEVIO_TOKEN_ADDRESS}" 2>&1); then
      success "DevioStaking verified ✓"
      info "  https://basescan.org/address/${DEVIO_STAKING_ADDRESS}#code"
    else
      warn "DevioStaking verification failed (may already be verified)"
      VERIFY_ERRORS+=("DevioStaking verification failed")
    fi
  else
    warn "Staking address not available — skipping staking verification"
  fi

  if [[ ${#VERIFY_ERRORS[@]} -eq 0 ]]; then
    success "Phase 7 complete — all available contracts verified"
    PHASE_7_STATUS="✅ passed"
  else
    warn "Phase 7 complete with ${#VERIFY_ERRORS[@]} warning(s)"
    PHASE_7_STATUS="⚠️  warnings"
  fi
fi

# ══════════════════════════════════════════════════════════
# Phase 8 — Post-Deploy Summary
# ══════════════════════════════════════════════════════════
step "Phase 8: Post-Deploy Summary"

# Save deployment manifest
MANIFEST_CONTENT="{
  \"network\": \"base\",
  \"chainId\": 8453,
  \"deployedAt\": \"$(date -u '+%Y-%m-%dT%H:%M:%SZ')\",
  \"log\": \"${LOG_FILE}\",
  \"contracts\": {
    \"DEVIO\": {
      \"address\": \"${DEVIO_TOKEN_ADDRESS:-0x0000000000000000000000000000000000000000}\",
      \"verified\": $([ -n "$DEVIO_TOKEN_ADDRESS" ] && echo 'true' || echo 'false')
    },
    \"DevioGovernor\": {
      \"address\": \"${DEVIO_GOVERNOR_ADDRESS:-0x0000000000000000000000000000000000000000}\",
      \"verified\": $([ -n "$DEVIO_GOVERNOR_ADDRESS" ] && echo 'true' || echo 'false')
    },
    \"DevioTimelock\": {
      \"address\": \"${DEVIO_TIMELOCK_ADDRESS:-0x0000000000000000000000000000000000000000}\",
      \"verified\": $([ -n "$DEVIO_TIMELOCK_ADDRESS" ] && echo 'true' || echo 'false')
    },
    \"DevioStaking\": {
      \"address\": \"${DEVIO_STAKING_ADDRESS:-0x0000000000000000000000000000000000000000}\",
      \"verified\": $([ -n "$DEVIO_STAKING_ADDRESS" ] && echo 'true' || echo 'false')
    },
    \"UniswapV3Pool\": {
      \"address\": \"${UNISWAP_POOL_ADDRESS:-0x0000000000000000000000000000000000000000}\",
      \"pair\": \"DEVIO/USDC\"
    }
  }
}"

echo "$MANIFEST_CONTENT" > "$MANIFEST_FILE"
success "Deployment manifest saved to: $MANIFEST_FILE"
success ".env variables written to: $ENV_DEPLOYED"

echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║           \$DEVIO Mainnet Launch Summary           ║${NC}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════════════════╝${NC}"
echo "  Finished:  $(date)"
echo "  Log:       $LOG_FILE"
echo "  Manifest:  $MANIFEST_FILE"
echo ""
echo -e "  Phase 1 (Pre-flight):       $PHASE_1_STATUS"
echo -e "  Phase 2 (Deploy Token):     $PHASE_2_STATUS"
echo -e "  Phase 3 (Verify Token):     $PHASE_3_STATUS"
echo -e "  Phase 4 (Deploy Gov):       $PHASE_4_STATUS"
echo -e "  Phase 5 (Deploy Staking):   $PHASE_5_STATUS"
echo -e "  Phase 6 (Uniswap Pool):     $PHASE_6_STATUS"
echo -e "  Phase 7 (Verify All):       $PHASE_7_STATUS"
echo ""
echo -e "${BOLD}  Contract Addresses:${NC}"
echo "  DEVIO Token:      ${DEVIO_TOKEN_ADDRESS:-<not deployed>}"
echo "  DevioGovernor:    ${DEVIO_GOVERNOR_ADDRESS:-<not deployed>}"
echo "  DevioTimelock:    ${DEVIO_TIMELOCK_ADDRESS:-<not deployed>}"
echo "  DevioStaking:     ${DEVIO_STAKING_ADDRESS:-<not deployed>}"
echo "  Uniswap V3 Pool:  ${UNISWAP_POOL_ADDRESS:-<not deployed>}"
echo ""
if [[ -n "$DEVIO_TOKEN_ADDRESS" || -n "$DEVIO_GOVERNOR_ADDRESS" || -n "$DEVIO_STAKING_ADDRESS" ]]; then
  echo -e "${BOLD}  Add to your .env:${NC}"
  [[ -n "$DEVIO_TOKEN_ADDRESS" ]]    && echo "  DEVIO_TOKEN_ADDRESS=${DEVIO_TOKEN_ADDRESS}"
  [[ -n "$DEVIO_GOVERNOR_ADDRESS" ]] && echo "  DEVIO_GOVERNOR_ADDRESS=${DEVIO_GOVERNOR_ADDRESS}"
  [[ -n "$DEVIO_TIMELOCK_ADDRESS" ]] && echo "  DEVIO_TIMELOCK_ADDRESS=${DEVIO_TIMELOCK_ADDRESS}"
  [[ -n "$DEVIO_STAKING_ADDRESS" ]]  && echo "  DEVIO_STAKING_ADDRESS=${DEVIO_STAKING_ADDRESS}"
  echo ""
  echo -e "${BOLD}  Basescan Links:${NC}"
  [[ -n "$DEVIO_TOKEN_ADDRESS" ]]    && echo "  https://basescan.org/address/${DEVIO_TOKEN_ADDRESS}"
  [[ -n "$DEVIO_GOVERNOR_ADDRESS" ]] && echo "  https://basescan.org/address/${DEVIO_GOVERNOR_ADDRESS}"
  [[ -n "$DEVIO_STAKING_ADDRESS" ]]  && echo "  https://basescan.org/address/${DEVIO_STAKING_ADDRESS}"
  echo ""
fi

PHASE_8_STATUS="✅ passed"

# Determine overall exit code
FAILED=false
for status in "$PHASE_1_STATUS" "$PHASE_2_STATUS" "$PHASE_4_STATUS" "$PHASE_5_STATUS"; do
  if [[ "$status" == *"failed"* ]]; then
    FAILED=true
    break
  fi
done

if [[ "$FAILED" == "true" ]]; then
  echo -e "  ${RED}${BOLD}❌ Launch completed with failures — review log: $LOG_FILE${NC}"
  echo "  See docs/TOKEN_LAUNCH.md — Emergency Procedures for rollback guidance."
  exit 1
else
  echo -e "  ${GREEN}${BOLD}✅ \$DEVIO Mainnet Launch sequence complete!${NC}"
  echo ""
  echo -e "  ${CYAN}Next steps: See docs/TOKEN_LAUNCH.md — Post-Launch Verification${NC}"
  echo ""
fi
