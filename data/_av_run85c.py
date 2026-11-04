#!/usr/bin/env python3
"""run#85c: decode fresh open sizes in window (word6 = collateral 1e6 per prior calibration)."""
import json, subprocess, collections, time

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
PREV_TIP = 53131924
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(m, p, url=RPC, tries=3):
    for _ in range(tries):
        d = curl(url, {"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
        if d and ("result" in d or "error" in d):
            return d
    return None


tip = int((rpc("eth_blockNumber", []) or {})["result"], 16)
logs = []
frm = PREV_TIP - 1
while frm <= tip:
    to = min(frm + 998, tip)
    d = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(frm), "toBlock": hex(to), "topics": [MOI]}])
    if d and "result" in d:
        logs.extend(d["result"])
    frm = to + 1

print("MOI events", len(logs), "window", PREV_TIP - 1, "..", tip)
rows = []
for e in logs:
    data = e.get("data", "0x")[2:]
    w = [data[i:i+64] for i in range(0, len(data), 64)]
    if len(w) < 7:
        continue
    coll = int(w[6], 16) / 1e6
    t1 = (e.get("topics") or [None, None])[1]
    trader = "0x" + t1[-40:] if t1 else "?"
    pair = int(w[0], 16) if w[0] else None
    lev = int(w[7], 16) / 1e10 if len(w) > 7 else None
    rows.append((coll, trader, pair, lev, e["transactionHash"], int(e["blockNumber"], 16)))

rows.sort(reverse=True)
print("TOP 15 FRESH OPENS (collateral USDC | notional = coll*lev):")
for coll, tr, pair, lev, tx, blk in rows[:15]:
    print(f"  {coll:>12,.2f} | x{lev or 0:<7.2f} | notional {coll*(lev or 0):>12,.0f} | pair {pair} | {tr} | blk {blk}")

agg = collections.defaultdict(float)
for coll, tr, pair, lev, tx, blk in rows:
    agg[tr] += coll * (lev or 0)
print("\nTOP TRADER AGG NOTIONAL (window):")
for tr, nt in sorted(agg.items(), key=lambda kv: -kv[1])[:12]:
    print(f"  {nt:>14,.0f} | {tr}")
over = [(c, t) for c, t, *_ in rows if c >= 100000]
print("\nOPENS >= 100K collateral:", len(over), over[:5])
