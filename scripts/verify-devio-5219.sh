#!/usr/bin/env bash
# READ-ONLY verification of DEVIO #5219 on Helixa. No writes.
# Usage: bash scripts/verify-devio-5219.sh
set -u
API="https://api.helixa.xyz/api/v2"
TID=5219
WALLET="0x23129c0472172D75bEd1e6dd061301796760Ecd9"

prof=$(curl -s "$API/agent/$TID")
dir=$(curl -s "$API/agents?search=DEVIO&limit=20" | python3 -c "import sys,json;d=json.load(sys.stdin);a=[x for x in d.get('agents',[]) if x.get('tokenId')==$TID];print(json.dumps(a[0]) if a else '{}')")

field(){ python3 -c "import sys,json;d=json.load(sys.stdin);print(d.get('$1','<missing>'))" <<<"$1"; }

echo "===== DEVIO #5219 — HELIXA VERIFICATION ====="
echo "[profile] name        : $(echo "$prof" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("name"))')"
echo "[profile] framework   : $(echo "$prof" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("framework"))')"
echo "[profile] verified    : $(echo "$prof" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("verified"))')"
echo "[profile] soulbound   : $(echo "$prof" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("soulbound"))')"
echo "[profile] credScore   : $(echo "$prof" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("credScore"))')"
echo "[profile] riskTol     : $(echo "$prof" | python3 -c 'import sys,json;p=json.load(sys.stdin).get("personality") or {};print(p.get("riskTolerance"))')"
echo "[profile] autonomy    : $(echo "$prof" | python3 -c 'import sys,json;p=json.load(sys.stdin).get("personality") or {};print(p.get("autonomyLevel"))')"
echo "[profile] owner       : $(echo "$prof" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("owner"))')"
echo "[directory] present   : $([ "$dir" != "{}" ] && echo YES || echo NO)"
echo "[directory] verified  : $(echo "$dir" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d.get("verified","n/a") if d else "ABSENT")' 2>/dev/null)"
echo "[directory] credScore : $(echo "$dir" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d.get("credScore","n/a") if d else "ABSENT")' 2>/dev/null)"

echo ""
echo "== PASS/FAIL (target state) =="
fail=0
chk(){ if [ "$2" = "$3" ]; then echo "  ✅ $1 = $2"; else echo "  ❌ $1 = $2 (want $3)"; fail=1; fi; }
chk "owner==DEVIO wallet" "$(echo "$prof" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("owner","").lower())')" "${WALLET,,}"
chk "verified"           "$(echo "$prof" | python3 -c 'import sys,json;print(str(json.load(sys.stdin).get("verified")).lower())')" "true"
chk "soulbound"          "$(echo "$prof" | python3 -c 'import sys,json;print(str(json.load(sys.stdin).get("soulbound")).lower())')" "true"
rt=$(echo "$prof" | python3 -c 'import sys,json;p=json.load(sys.stdin).get("personality") or {};print(p.get("riskTolerance") or 0)')
al=$(echo "$prof" | python3 -c 'import sys,json;p=json.load(sys.stdin).get("personality") or {};print(p.get("autonomyLevel") or 0)')
[ "$rt" -ge 1 ] && [ "$rt" -le 10 ] && echo "  ✅ riskTolerance=$rt in [1,10]" || { echo "  ❌ riskTolerance=$rt (want 1-10)"; fail=1; }
[ "$al" -ge 1 ] && [ "$al" -le 10 ] && echo "  ✅ autonomyLevel=$al in [1,10]" || { echo "  ❌ autonomyLevel=$al (want 1-10)"; fail=1; }
[ "$dir" != "{}" ] && echo "  ✅ visible in directory" || { echo "  ❌ ABSENT from directory"; fail=1; }
echo ""
[ "$fail" = "0" ] && echo "RESULT: ✅ ALL CHECKS PASS" || echo "RESULT: ❌ FIXES NEEDED (see above)"
