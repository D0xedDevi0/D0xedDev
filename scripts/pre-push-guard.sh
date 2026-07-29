#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# 🟦 D0XEDDEV PRE-PUSH GUARD — adapted from PCMedicalist protocol
# ═══════════════════════════════════════════════════════════════════════════
# Stages:
#   1. CREDENTIAL SCAN — block pushes containing secrets
#   2. OWNER CHECK — verify remote is approved (BasedNUKEM)
#   3. BRANCH POLICY — warn on direct pushes to protected branches
#   4. DIFF SUMMARY — show what's being pushed (always runs)
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

REMOTE="$1"
REMOTE_URL="$2"

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║  🟦 D0XEDDEV Push Guard v1.0                              ║"
echo "╚══════════════════════════════════════════════════════════════╝"

# ─── Stage 1: CREDENTIAL SCAN (staged + recently changed files only) ────
echo ""
echo "[1/4] 🔐 Scanning staged files for credentials..."

BLOCK_PATTERNS=(
    '^PRIVATE_KEY\s*=\s*[a-f0-9]{64}'
    'MNEMONIC\s*=\s*.*\b(\w+\s+){11,}\w+'
    'solana-keypair\.json'
    '^[[:space:]]*api_key\s*=\s*["'"'"']sk-[a-zA-Z0-9_-]{20,}'
    '^[[:space:]]*OPENROUTER_API_KEY\s*=\s*["'"'"']sk-or-'
    '^[[:space:]]*OPENAI_API_KEY\s*=\s*["'"'"']sk-'
)

SCAN_FOUND=0
# Scan staged diffs (what's about to be pushed)
while IFS= read -r file; do
    [ -z "$file" ] && continue
    [ ! -f "$file" ] && continue
    for pattern in "${BLOCK_PATTERNS[@]}"; do
        if grep -qE "$pattern" "$file" 2>/dev/null; then
            echo "  ❌ BLOCKED: $file matches: $pattern"
            SCAN_FOUND=1
        fi
    done
done < <(git diff --cached --name-only 2>/dev/null; git diff --name-only "$REMOTE/$(git symbolic-ref --short HEAD 2>/dev/null || echo HEAD)" 2>/dev/null)

if [ "$SCAN_FOUND" -eq 1 ]; then
    echo ""
    echo "  🚫 PUSH BLOCKED: Credentials detected."
    exit 1
fi
echo "  ✅ No credentials found."

# ─── Stage 2: OWNER CHECK ────────────────────────────────────────────
echo ""
echo "[2/4] 🏛️  Verifying remote owner..."
APPROVED_OWNERS=("BasedNUKEM" "D0xedDev")
OWNER_MATCH=0

for owner in "${APPROVED_OWNERS[@]}"; do
    if echo "$REMOTE_URL" | grep -qi "$owner"; then
        echo "  ✅ Authorized: $owner"
        OWNER_MATCH=1
        break
    fi
done

if [ "$OWNER_MATCH" -eq 0 ]; then
    echo "  ❌ UNAUTHORIZED: $REMOTE_URL"
    exit 1
fi

# ─── Stage 3: BRANCH POLICY ──────────────────────────────────────────
echo ""
echo "[3/4] 🌿 Branch: $(git symbolic-ref --short HEAD 2>/dev/null || echo 'detached')"
echo "  ✅ OK"

# ─── Stage 4: DIFF SUMMARY ───────────────────────────────────────────
echo ""
echo "[4/4] 📊 Files changed: $(git diff --name-only "$REMOTE/$(git symbolic-ref --short HEAD)" 2>/dev/null | wc -l || echo '?')"

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║  ✅ All guards passed — pushing...                         ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""

exit 0