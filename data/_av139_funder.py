#!/usr/bin/env python3
"""run#139 probe v3: (a) router impl ABI -> delegation getters; (b) funder of operator EOAs."""
import json, subprocess, re

RPCS = ["https://base.meowrpc.com", "https://base.drpc.org",
        "https://gateway.tenderly.co/public/base", "https://base-pokt.nodies.app"]
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
T = "0x74b2cb121fc5b057dd66b582dfc263153263104b"
OPS = ["0x30556a3dcc70231ef98401884979a3c329a7bbc3",
       "0x248252caf5b1ee97351a09d1c7aa725d0d57b4ba",
       "0x7c97dcf0d82006c959bc1fa27d3a5bc57d420aaa",
       "0x387a30c267e6f7ca9262ca12cd7ee7e48ffbb769"]


def curl(url, payload, timeout=40):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(m, p, tries=8):
    for i in range(tries):
        u = RPCS[i % len(RPCS)]
        d = curl(u, {"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
        if d and "result" in d and d["result"] is not None:
            return d
        if d and "error" in d and "pruned" not in str(d["error"]).lower():
            return d
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


# ---- (a) router implementation + ABI ----
d = rpc("eth_getStorageAt", [ROUTER, "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc", "latest"])
impl = "0x" + (d["result"][-40:]) if d else None
print("ROUTER impl:", impl)
if impl and impl != "0x" + "0" * 40:
    r = subprocess.run(["curl", "-s", "--max-time", "30",
                        f"https://sourcify.dev/server/v2/contract/8453/{impl}?fields=abi"], capture_output=True, text=True)
    try:
        abi = json.loads(r.stdout).get("abi") or []
        names = sorted({f.get("name", "") for f in abi if f.get("type") == "function"})
        print("IMPL fn count", len(names))
        for n in names:
            if re.search(r"deleg|trader|open|owner|admin|vault", n, re.I):
                print("   FN", n)
    except Exception as e:
        print("abi fetch failed", e, r.stdout[:200])

# ---- (b) funder of operator EOAs, via balance bisect ----
tip = hx(rpc("eth_blockNumber", [])["result"])
print("TIP", tip)


def bal(a, b):
    d = rpc("eth_getBalance", [a, hex(b)])
    return hx((d or {}).get("result", "0x0"))


def first_bal_block(a, lo, hi):
    if bal(a, hi) == 0:
        return None
    while lo < hi:
        mid = (lo + hi) // 2
        if bal(a, mid) > 0:
            hi = mid
        else:
            lo = mid + 1
    return lo


for a in OPS:
    b = first_bal_block(a, 33_000_000, tip)
    print("OP", a, "first_funded_blk", b)
    if not b:
        continue
    blk = (rpc("eth_getBlockByNumber", [hex(b), True]) or {}).get("result") or {}
    hits = []
    for tx in blk.get("transactions", []) or []:
        inp = (tx.get("input") or "").lower()
        # direct native transfer
        if (tx.get("to") or "").lower() == a:
            hits.append(("direct", tx["from"], int(tx.get("value", "0x0"), 16)))
        # trace-less heuristic: address inside calldata of a call (batch/airdrop/faucet)
        elif a[2:].lower() in inp:
            hits.append(("calldata", tx["from"], tx.get("to")))
    for h in hits[:5]:
        print("    funder", h)
