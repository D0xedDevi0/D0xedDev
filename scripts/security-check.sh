#!/usr/bin/env bash
# security-check.sh — Automated Solidity security scanner for D0XEDDEV contracts
#
# Sources: ethskills.com/security · ethereum.org/en/developers/docs/smart-contracts/security/
#
# Usage: bash scripts/security-check.sh
# Checks for common Solidity security pitfalls across devio-contracts/contracts/.
# Exit code 0 = no critical issues found; 1 = one or more critical issues detected.

set -euo pipefail

CONTRACTS_DIR="devio-contracts/contracts"
REPORT_FILE="/tmp/devio-security-report.txt"
ISSUES=0
WARNINGS=0

# Colour output
RED='\033[0;31m'
YELLOW='\033[1;33m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
NC='\033[0m'

print_header() {
    echo ""
    echo -e "${CYAN}════════════════════════════════════════════════════════════${NC}"
    echo -e "${CYAN}  D0XEDDEV Solidity Security Scanner${NC}"
    echo -e "${CYAN}  Source: devio-contracts/contracts/${NC}"
    echo -e "${CYAN}════════════════════════════════════════════════════════════${NC}"
    echo ""
}

print_check() {
    echo -e "  ${CYAN}[CHECK]${NC} $1"
}

print_ok() {
    echo -e "  ${GREEN}[OK]${NC}    $1"
}

print_warn() {
    echo -e "  ${YELLOW}[WARN]${NC}  $1"
    WARNINGS=$((WARNINGS + 1))
}

print_issue() {
    echo -e "  ${RED}[ISSUE]${NC} $1"
    ISSUES=$((ISSUES + 1))
}

# ── Check 1: tx.origin usage ──────────────────────────────────────────────────
check_tx_origin() {
    print_check "tx.origin authorization (should use msg.sender instead)"
    matches=$(grep -rn "tx\.origin" "$CONTRACTS_DIR" --include="*.sol" 2>/dev/null || true)
    if [ -n "$matches" ]; then
        print_issue "tx.origin found — use msg.sender for access control:"
        echo "$matches" | while IFS= read -r line; do
            echo "          $line"
        done
    else
        print_ok "No tx.origin authorization found"
    fi
}

# ── Check 2: Unchecked external calls (low-level .call without return check) ─
check_unchecked_calls() {
    print_check "Unchecked low-level .call() return values"
    matches=$(grep -rn "\.call{" "$CONTRACTS_DIR" --include="*.sol" 2>/dev/null \
        | grep -v "bool.*=\|require\|if\s*(" || true)
    if [ -n "$matches" ]; then
        print_warn "Possible unchecked .call() — verify return value is checked:"
        echo "$matches" | while IFS= read -r line; do
            echo "          $line"
        done
    else
        print_ok "No unchecked .call() patterns detected"
    fi
}

# ── Check 3: Missing nonReentrant on external-call functions ─────────────────
check_reentrancy() {
    print_check "Functions making external calls without nonReentrant guard"
    # Look for external/public functions that contain .transfer, .call, or safeTransfer
    # but are NOT marked nonReentrant. This is a heuristic check, not exhaustive.
    files=$(find "$CONTRACTS_DIR" -name "*.sol" | grep -v Mock | grep -v interfaces)
    for f in $files; do
        contract=$(basename "$f")
        # Count functions with external calls
        ext_call_count=$(grep -c "safeTransfer\|\.transfer\|\.call{" "$f" 2>/dev/null || echo 0)
        # Count nonReentrant usages
        guard_count=$(grep -c "nonReentrant" "$f" 2>/dev/null || echo 0)
        if [ "$ext_call_count" -gt 0 ] && [ "$guard_count" -eq 0 ]; then
            print_warn "$contract has ${ext_call_count} external transfer(s) but 0 nonReentrant guards"
        fi
    done
    print_ok "Reentrancy guard check complete (see warnings above if any)"
}

# ── Check 4: Missing access control on state-changing functions ───────────────
check_access_control() {
    print_check "State-changing functions without access control modifiers"
    # Check for public/external functions that modify state (not view/pure) without
    # onlyOwner, onlyRole, or whenNotPaused
    files=$(find "$CONTRACTS_DIR" -name "*.sol" | grep -v Mock | grep -v interfaces)
    for f in $files; do
        contract=$(basename "$f")
        # Look for functions that set state (assignment patterns) without access control
        unguarded=$(awk '
            /function [a-zA-Z_]+\(/ && !/view|pure|returns/ {
                func = $0
                getline
                if ($0 !~ /onlyOwner|onlyRole|whenNotPaused|internal|private/) {
                    if (func !~ /constructor|receive|fallback/) {
                        print FILENAME ":" NR ": " func
                    }
                }
            }
        ' "$f" 2>/dev/null | head -3 || true)
        if [ -n "$unguarded" ]; then
            print_warn "$contract — possible unguarded functions (manual review needed):"
            echo "$unguarded" | while IFS= read -r line; do
                echo "          $line"
            done
        fi
    done
    print_ok "Access control check complete"
}

# ── Check 5: require() with string messages (gas cost — use custom errors) ───
check_require_strings() {
    print_check "require() with string messages (prefer custom errors for gas savings)"
    matches=$(grep -rn 'require(.*"' "$CONTRACTS_DIR" --include="*.sol" 2>/dev/null || true)
    if [ -n "$matches" ]; then
        count=$(echo "$matches" | wc -l)
        print_warn "${count} require() with string message(s) — consider custom errors:"
        echo "$matches" | head -5 | while IFS= read -r line; do
            echo "          $line"
        done
    else
        print_ok "All error handling uses custom errors (no require strings)"
    fi
}

# ── Check 6: Deprecated block.timestamp in comparison (flash loan risk) ───────
check_timestamp() {
    print_check "block.timestamp used as deadline (acceptable) vs for randomness (bad)"
    rng_matches=$(grep -rn "block\.timestamp.*%\|% block\.timestamp\|rand.*block\.timestamp" \
        "$CONTRACTS_DIR" --include="*.sol" 2>/dev/null || true)
    if [ -n "$rng_matches" ]; then
        print_issue "block.timestamp used for pseudo-randomness — NOT secure:"
        echo "$rng_matches" | while IFS= read -r line; do
            echo "          $line"
        done
    else
        print_ok "No block.timestamp pseudo-randomness detected"
    fi
}

# ── Check 7: SPDX license identifier ─────────────────────────────────────────
check_spdx() {
    print_check "SPDX-License-Identifier present in all contracts"
    files=$(find "$CONTRACTS_DIR" -name "*.sol")
    missing=0
    for f in $files; do
        if ! grep -q "SPDX-License-Identifier" "$f" 2>/dev/null; then
            print_warn "Missing SPDX license in $(basename "$f")"
            missing=$((missing + 1))
        fi
    done
    if [ "$missing" -eq 0 ]; then
        print_ok "All contracts have SPDX-License-Identifier"
    fi
}

# ── Check 8: Pragma version pinning ──────────────────────────────────────────
check_pragma() {
    print_check "Solidity pragma version (should be ^0.8.x or exact)"
    floating=$(grep -rn "pragma solidity \^0\.[0-7]\|pragma solidity >" \
        "$CONTRACTS_DIR" --include="*.sol" 2>/dev/null || true)
    if [ -n "$floating" ]; then
        print_warn "Floating pragma or old version detected:"
        echo "$floating" | while IFS= read -r line; do
            echo "          $line"
        done
    else
        print_ok "All pragmas use Solidity 0.8.x (overflow protection enabled)"
    fi
}

# ── Report ────────────────────────────────────────────────────────────────────
generate_report() {
    echo ""
    echo -e "${CYAN}════════════════════════════════════════════════════════════${NC}"
    echo -e "${CYAN}  Security Scan Report${NC}"
    echo -e "${CYAN}════════════════════════════════════════════════════════════${NC}"
    echo ""
    echo -e "  Critical Issues : ${RED}${ISSUES}${NC}"
    echo -e "  Warnings        : ${YELLOW}${WARNINGS}${NC}"
    echo ""
    if [ "$ISSUES" -gt 0 ]; then
        echo -e "  ${RED}❌ FAIL — ${ISSUES} critical issue(s) require attention before deployment.${NC}"
    elif [ "$WARNINGS" -gt 0 ]; then
        echo -e "  ${YELLOW}⚠️  PASS WITH WARNINGS — Review ${WARNINGS} warning(s) before deployment.${NC}"
    else
        echo -e "  ${GREEN}✅ PASS — No critical issues detected.${NC}"
    fi
    echo ""
    echo "  Full checklist:  docs/SecurityChecklist.md"
    echo "  ethskills.com:   https://ethskills.com/security"
    echo "  ethereum.org:    https://ethereum.org/en/developers/docs/smart-contracts/security/"
    echo ""
}

# ── Main ──────────────────────────────────────────────────────────────────────
main() {
    print_header
    check_tx_origin
    echo ""
    check_unchecked_calls
    echo ""
    check_reentrancy
    echo ""
    check_access_control
    echo ""
    check_require_strings
    echo ""
    check_timestamp
    echo ""
    check_spdx
    echo ""
    check_pragma
    generate_report
    if [ "$ISSUES" -gt 0 ]; then
        exit 1
    fi
}

main "$@"
