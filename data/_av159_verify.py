#!/usr/bin/env python3
"""run#159 verify: MOI>=20K by wallet, standing-trigger wallets, whale book x3."""
import json, subprocess, datetime, collections

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
FROM = 53430249
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
WATCH = {
    "0x0915deb3": "0x0915deb3",
    "0x0deea195": "0x0deea195",
    "0x055a36e1": "0x055a36e1",
    "0x471801ab": "0x471801ab",
    "0x6aeea90d": "0x6aeea90d",
    "0x7032223c": "0x7032223c",
}


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(m, p, tries=4):
    for _ in range(tries):
        d = curl(RPC, {"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
        if d and ("result" in d or "error" in d):
            return d
    return None


def jget(url, tries=3):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "30", "-A", "Mozilla/5.0", url], capture_output=True, text=True)
        try:
            return json.loads(p.stdout)
        except Exception:
            continue
    return None


def hx(x):
    return int(x, 16)


TS = {}


def ts(bn):
    if bn not in TS:
        d = rpc("eth_getBlockByNumber", [hex(bn), False])
        TS[bn] = datetime.datetime.fromtimestamp(hx(d["result"]["timestamp"]), datetime.UTC).strftime("%H:%M:%SZ") if d and d.get("result") else "?"
    return TS[bn]


print("=== run#159 verify", datetime.datetime.now(datetime.UTC).strftime("%H:%M UTC"), "===")
tip = hx(rpc("eth_blockNumber", [])["result"])
print("TIP", tip, ts(tip))

logs = []
f = FROM
while f <= tip:
    t = min(f + 9000, tip)
    d = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t), "topics": [MOI]}])
    if d and d.get("result"):
        logs.extend(d["result"])
    f = t + 1
print("MOI events in window:", len(logs))
big = []
for e in logs:
    w = [int(e["data"][2:][i:i + 64], 16) for i in range(0, len(e["data"][2:]), 64)]
    trader = "0x" + e["topics"][1][-40:] if len(e["topics"]) > 1 else "?"
    pair = w[0] if w else None
    coll = w[6] / 1e6 if len(w) > 6 else 0
    lev = w[7] / 1e10 if len(w) > 7 else 0
    isbuy = w[4] if len(w) > 4 else None
    if coll >= 20000:
        big.append((e["blockNumber"], trader, pair, coll, lev, isbuy))
big.sort(key=lambda x: hx(x[0]))
print("\nMOI collateral >= 20K in window:")
for b, tr, pair, coll, lev, isbuy in big:
    print(f"  blk {b} {ts(hx(b))} {tr} pair{pair} coll {coll:,.2f} lev {lev} buy={isbuy}")
print("\nMOI >= 50K count:", sum(1 for x in big if x[3] >= 50000),
      "| distinct wallets >=50K:", len({x[1].lower() for x in big if x[3] >= 50000}))

# per-wallet MOI aggregation (all sizes)
agg = collections.defaultdict(lambda: {"n": 0, "sum": 0.0, "max": 0.0, "pairs": set(), "levs": set()})
for e in logs:
    w = [int(e["data"][2:][i:i + 64], 16) for i in range(0, len(e["data"][2:]), 64)]
    trader = ("0x" + e["topics"][1][-40:]).lower() if len(e["topics"]) > 1 else "?"
    coll = w[6] / 1e6 if len(w) > 6 else 0
    a = agg[trader]
    a["n"] += 1
    a["sum"] += coll
    a["max"] = max(a["max"], coll)
    a["pairs"].add(w[0] if w else None)
    a["levs"].add(round(w[7] / 1e10, 1) if len(w) > 7 else None)
print("\nTOP wallets by MOI count (window):")
for tr, a in sorted(agg.items(), key=lambda kv: -kv[1]["n"])[:12]:
    print(f"  {tr} n={a['n']} sum={a['sum']:,.2f} max={a['max']:,.2f} pairs={sorted(x for x in a['pairs'] if x is not None)} levs={sorted(x for x in a['levs'] if x)}")

print("\n=== standing-trigger wallets ===")
for name, pre in WATCH.items():
    hits = [e for e in logs if any(pre[2:] in (t or "").lower() for t in e["topics"][1:])]
    if not hits:
        print(f"  {name}: 0 MOI events")
        continue
    tot = 0.0
    mx = 0.0
    pairs = set()
    for e in hits:
        w = [int(e["data"][2:][i:i + 64], 16) for i in range(0, len(e["data"][2:]), 64)]
        c = w[6] / 1e6 if len(w) > 6 else 0
        tot += c
        mx = max(mx, c)
        pairs.add(w[0] if w else None)
    print(f"  {name}: n={len(hits)} sum={tot:,.2f} max={mx:,.2f} pairs={sorted(x for x in pairs if x is not None)}")

print("\n=== whale book x3 (>60s apart) ===")
for i in range(3):
    b = jget(f"https://core.avantisfi.com/user-data?trader={WHALE}")
    pos = b.get("positions", []) if isinstance(b, dict) else None
    print(f"read{i} {datetime.datetime.now(datetime.UTC).strftime('%H:%M:%SZ')}: positions={len(pos) if pos is not None else 'FAIL'}",
          json.dumps(pos[:2])[:400] if pos else "")
    if i < 2:
        subprocess.run(["sleep", "65"])
print("DONE")
