#!/usr/bin/env bash
# DEVIO Copycat Watch — scans DexScreener for new "DEVIO" lookalikes weekly.
# Only reports tokens NOT in the canonical registry.
# Run: bash copycat-watch.sh
set -uo pipefail

REGISTRY="/opt/data/D0XEDDEV/data/devio-token-registry.json"
SEARCH_TERMS=("DEVIO" "Devio" "D0xed" "D0XED")

# Extract known-good addresses from registry
KNOWN=$(python3 -c "
import json, sys
with open('$REGISTRY') as f:
    d = json.load(f)
# all real tokens + known copycats
addrs = set()
for t in d.get('tokens', []):
    if t.get('contract'): addrs.add(t['contract'].lower())
for c in d.get('knownCopycats', []):
    if c.get('contract'): addrs.add(c['contract'].lower())
for a in sorted(addrs):
    print(a)
")

echo "=== DEVIO COPYCAT WATCH — $(date -u +"%Y-%m-%d %H:%M UTC") ==="
echo "known addresses (${#KNOWN}):"
echo "$KNOWN" | while read a; do echo "  $a"; done

FOUND=()
for term in "${SEARCH_TERMS[@]}"; do
  echo ""
  echo "  searching: $term"
  RESP=$(curl -s -m 20 "https://api.dexscreener.com/latest/dex/search?q=$term" 2>/dev/null || echo '{"pairs":[]}')
  PAIRS=$(python3 -c "
import json, sys
d = json.loads(sys.stdin.read())
for p in d.get('pairs', []):
    bt = p.get('baseToken', {})
    addr = bt.get('address', '')
    if addr:
        print(json.dumps({
            'chain': p.get('chainId'),
            'symbol': bt.get('symbol'),
            'name': bt.get('name'),
            'address': addr,
            'url': p.get('url'),
            'created': p.get('pairCreatedAt'),
            'vol24h': (p.get('volume') or {}).get('h24', 0)
        }))
" <<< "$RESP" 2>/dev/null)

  while IFS= read -r pair_json; do
    addr=$(python3 -c "import json,sys; print(json.loads(sys.stdin.read())['address'].lower())" <<< "$pair_json")
    if echo "$KNOWN" | grep -qFx "$addr"; then
      continue # known — skip
    fi
    FOUND+=("$pair_json")
    echo "  📍 COPYCAT: $(python3 -c "print(json.loads(open(0).read())['symbol'])" <<< "$pair_json") / $(python3 -c "print(json.loads(open(0).read())['name'])" <<< "$pair_json") on $(python3 -c "print(json.loads(open(0).read())['chain'])" <<< "$pair_json")"
    echo "     $(python3 -c "print(json.loads(open(0).read())['address'])" <<< "$pair_json")"
    echo "     $(python3 -c "print(json.loads(open(0).read())['url'])" <<< "$pair_json")"
    echo ""
  done <<< "$PAIRS"
done

if [ ${#FOUND[@]} -eq 0 ]; then
  echo ""
  echo "✅ No new copycats. DEVIO brand clean."
else
  echo ""
  echo "⚠️  ${#FOUND[@]} potential copycats found — review and update registry."
fi
