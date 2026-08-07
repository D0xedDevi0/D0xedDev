#!/bin/bash
# ============================================================
# D0XEDDEV Fee Claim Pipeline
# Claims trading fees from DEVIO token + x402 revenue
# ============================================================
# DEVIO token (dry-run, not live yet):
#   Base: 0x6b49b8fFc0D49eC66b5Cf2a2ca83b38e497EfBA3
#   Pool: 0xe12ee9a0d5369ae07de1243c24546873c748dc56  
#   Fee recipient: 0x23129c0472172d75bed1e6dd061301796760ecd9
#   Protocol: 0x21e2ce70...  (5%)
#   Creator:   0x23129c0472172d75bed1e6dd061301796760ecd9 (95%)
# ============================================================

set -euo pipefail

BANKR_API_KEY="${BANKR_API_KEY:-}"
TOKEN_ADDRESS="0x6b49b8fFc0D49eC66b5Cf2a2ca83b38e497EfBA3"
FEE_RECIPIENT="0x23129c0472172d75bed1e6dd061301796760ecd9"
X402_SERVICE="agent-intel,scam-score,trading-signals,social-generate,agent-directory-premium"

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo "╔══════════════════════════════════════╗"
echo "║   D0XEDDEV Fee Claim Pipeline        ║"
echo "║   DEVIO Token + x402 Revenue         ║"
echo "╚══════════════════════════════════════╝"
echo ""

# ─── 1. Check Bankr auth ───
if [ -z "$BANKR_API_KEY" ]; then
    if [ -f /opt/data/.bankr-api-key ]; then
        export BANKR_API_KEY=$(cat /opt/data/.bankr-api-key)
        echo -e "${GREEN}✓${NC} Loaded Bankr API key from file"
    else
        echo -e "${RED}✗${NC} BANKR_API_KEY not set and /opt/data/.bankr-api-key missing"
        exit 1
    fi
fi

# ─── 2. x402 Revenue Summary ───
echo ""
echo "▸ x402 Revenue Summary"
echo "───────────────────────────────────────"
echo "Service                    Price     Reqs/30d    Revenue"
echo "───────────────────────────────────────"

TOTAL_MONTHLY=0
for svc in $(echo $X402_SERVICE | tr ',' ' '); do
    case $svc in
        agent-intel) PRICE="0.050000" ;;
        scam-score)  PRICE="0.010000" ;;
        trading-signals) PRICE="0.010000" ;;
        social-generate) PRICE="0.050000" ;;
        agent-directory-premium) PRICE="0.030000" ;;
        *) PRICE="0.000000" ;;
    esac
    
    echo "  $svc                      $PRICE     —/mo      — USDC"
    TOTAL_MONTHLY=$(echo "$TOTAL_MONTHLY + $PRICE" | bc)
done

echo "───────────────────────────────────────"
echo "TOTAL PRICE/REQUEST:             $TOTAL_MONTHLY USDC"
echo ""

# ─── 3. Trading Fee Estimation ───
echo "▸ DEVIO Token Trading Fees"
echo "───────────────────────────────────────"
echo "  Token:   $TOKEN_ADDRESS"
echo "  Pool:    0xe12ee9a...c56"
echo "  Recipient:  $FEE_RECIPIENT (95% creator)"
echo "  Protocol:   0x21e2ce70... (5%)"
echo ""
echo "  STATUS: Token not live yet (dry-run only)"
echo "  Run 'bankr launch' to deploy, then re-run this pipeline."
echo ""

# ─── 4. Claim Instructions ───
echo "▸ Claim Instructions (when live)"
echo "───────────────────────────────────────"
echo "  Token fees auto-accumulate in pool contract."
echo "  To claim: npx @bankr/cli token claim-fees --token $TOKEN_ADDRESS"
echo ""
echo "  x402 revenue auto-deposits to your Bankr wallet."
echo "  Check: npx @bankr/cli x402 revenue"
echo ""

# ─── 5. Revenue Projection ───
echo "▸ Revenue Projection (conservative)"
echo "───────────────────────────────────────"
echo "  Scenario      | Reqs/day | Revenue/day | Revenue/month"
echo "  ──────────────┼──────────┼─────────────┼──────────────"
echo "  Conservative  |    10    |    1.50     |    45.00 USDC"
echo "  Moderate      |   100    |   15.00     |   450.00 USDC"
echo "  Optimistic    |  1000    |  150.00     |  4500.00 USDC"
echo ""

echo -e "${GREEN}✅ Fee claim pipeline ready — token is not live, run 403 before deploy first.${NC}"