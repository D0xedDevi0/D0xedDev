#!/usr/bin/env python3
"""run#160 probe2: WHALE 24h+ trading rhythm -> is the 19:37 stop routine or new?"""
import json, subprocess, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc".lower()
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
FROM, TO = 53370000, 53433819   # ~Nov 1 15:00Z -> Nov 2 22:09Z  (~40h)

def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try: return json.loads(p.stdout)
    except Exception: return None

def rpc(m, p, tries=5):
    for _ in range(tries):
        d = curl(RPC, {"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
        if d and ("result" in d or "error" in d): return d
    return None

def hx(x): return int(x, 16)
TS = {}
def ts(bn):
    if bn not in TS:
        d = rpc("eth_getBlockByNumber", [hex(bn), False])
        TS[bn] = datetime.datetime.fromtimestamp(hx(d["result"]["timestamp"]), datetime.UTC).strftime("%m-%d %H:%M:%SZ") if d else "?"
    return TS[bn]

logs, f = [], FROM
while f <= TO:
    t = min(f + 9000, TO)
    d = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t),
                             "topics": [MOI, "0x" + "0" * 24 + WHALE[2:]]}])
    if d and d.get("result"): logs.extend(d["result"])
    f = t + 1
logs.sort(key=lambda e: hx(e["blockNumber"]))
print("WHALE MOI events", ts(FROM), "->", ts(TO), ":", len(logs))

byhour = {}
prev = None
rows = []
for e in logs:
    bn = hx(e["blockNumber"])
    w = [e["data"][2:][i:i + 64] for i in range(0, len(e["data"][2:]), 64)]
    coll = int(w[6], 16) / 1e6 if len(w) > 6 else 0
    lev = int(w[7], 16) / 1e10 if len(w) > 7 else 0
    isbuy = int(w[4], 16) if len(w) > 4 else None
    t = ts(bn)
    rows.append((t, coll, lev, isbuy, bn))
    byhour[t[:8] + t[9:11]] = byhour.get(t[:8] + t[9:11], 0) + 1

for t, coll, lev, isbuy, bn in rows:
    gap = ""
    print(f"  {t} blk {bn} coll {coll:,.2f} lev {lev} buy={isbuy}")

print("\n=== events per hour (activity map) ===")
for k in sorted(byhour):
    print(f"  {k}Z  {'#'*byhour[k]} ({byhour[k]})")

gaps = []
for i in range(1, len(rows)):
    gaps.append((rows[i][0], rows[i][4] - rows[i-1][4], rows[i][0]))
print("\n=== longest 8 intra-day gaps (blocks) ===")
for t, g, _ in sorted(gaps, key=lambda x: -x[1])[:8]:
    print(f"  ending {t}: {g} blocks (~{g/1730:.1f}h)")
