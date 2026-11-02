#!/usr/bin/env python3
"""Last-N-block MOI per-trader breakdown + code class."""
import json, subprocess, collections, sys
RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
SPAN = int(sys.argv[1]) if len(sys.argv) > 1 else 1800


def rpc(m, p, tries=4):
    for _ in range(tries):
        r = subprocess.run(["curl", "-s", "--max-time", "40", "-H", "Content-Type: application/json",
                            "-A", "Mozilla/5.0", "-X", "POST", "--data-binary",
                            json.dumps({"jsonrpc": "2.0", "id": 1, "method": m, "params": p}), RPC],
                           capture_output=True, text=True)
        try:
            d = json.loads(r.stdout)
            if isinstance(d, dict) and "result" in d:
                return d["result"]
        except Exception:
            pass
    return None


tip = int(rpc("eth_blockNumber", []), 16)
frm = tip - SPAN
logs = []
f = frm
while f <= tip:
    t = min(f + 800, tip)
    res = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t), "topics": [MOI]}])
    if isinstance(res, list):
        logs += res
    f = t + 1
print(f"window {frm}..{tip} ({SPAN} blocks ~{SPAN/1800:.2f}h)  MOI={len(logs)}")

code = {}


def cls(a):
    if a not in code:
        c = rpc("eth_getCode", [a, "latest"]) or "0x"
        if c in ("0x", ""):
            code[a] = "EOA"
        elif c.startswith("0xef0100"):
            code[a] = "7702->" + c[8:48]
        else:
            code[a] = "CONTRACT"
    return code[a]


agg = collections.defaultdict(lambda: [0, 0.0, 0.0, collections.Counter(), collections.Counter()])
for e in logs:
    d = (e.get("data") or "0x")[2:]
    w = [d[i:i + 64] for i in range(0, len(d), 64)]
    if len(w) < 12:
        continue
    coll = int(w[6], 16) / 1e6
    lev = int(w[7], 16) / 1e10
    pair = int(w[0], 16)
    t1 = (e.get("topics") or [None, None])[1]
    a = "0x" + t1[-40:] if t1 else "?"
    g = agg[a]
    g[0] += 1
    g[1] += coll
    g[2] = max(g[2], coll)
    g[3][pair] += 1
    g[4][round(lev, 1)] += 1

print("per-trader (sorted by collateral sum):")
for a, g in sorted(agg.items(), key=lambda x: -x[1][1])[:20]:
    print(f"  {a} n={g[0]:>3} sum={g[1]:>10,.2f} max={g[2]:>9,.2f} cls={cls(a)} pairs={dict(g[3].most_common(6))}")
n7702 = sum(g[0] for a, g in agg.items() if cls(a).startswith("7702"))
nz = sum(1 for a in agg if not cls(a).startswith("7702") and cls(a) == "EOA")
print(f"tot={sum(g[0] for g in agg.values())} traders={len(agg)} 7702events={n7702} ({n7702/max(sum(g[0] for g in agg.values()),1)*100:.1f}%) unique_EOA_traders={nz}")
