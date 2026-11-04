#!/usr/bin/env python3
"""run#158 verify: MOI>=50K in-window by wallet, 3rd+ book read, whale buy-flag confirm."""
import json, subprocess, datetime, collections

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
FROM = 53426583
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"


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


print("=== run#158 verify", datetime.datetime.now(datetime.UTC).strftime("%H:%M UTC"), "===")
tip = hx(rpc("eth_blockNumber", [])["result"])
print("TIP", tip, ts(tip))

# MOI events in window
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

# whale buy flags from /top
print("\n=== whale /top buy flags (last 12) ===")
d = jget(f"https://api.avantisfi.com/v2/history/portfolio/top/{WHALE}/40/1793400000")
pf = (d or {}).get("portfolio") or []


def pt(x):
    if isinstance(x, (int, float)):
        return int(x)
    try:
        return int(datetime.datetime.fromisoformat(str(x).replace("Z", "+00:00")).timestamp())
    except Exception:
        return 0


rs = []
for row in pf:
    ev = (row.get("event") or {})
    a = (ev.get("args") or {}).get("t") or {}
    rs.append((pt(row.get("timeStamp")), a.get("pairIndex"), a.get("buy"), a.get("leverage"),
               a.get("initialPosToken"), a.get("openPrice"), (ev.get("args") or {}).get("price"),
               row.get("_grossPnl"), row.get("_mapped_netPnl"), a.get("sl"), a.get("tp"), int(a.get("timestamp") or 0)))
rs.sort()
for r in rs[-12:]:
    t = datetime.datetime.fromtimestamp(r[0], datetime.UTC).strftime("%H:%M:%SZ")
    o = datetime.datetime.fromtimestamp(r[11], datetime.UTC).strftime("%H:%M:%SZ") if r[11] else "?"
    print(f"  open {o} -> close {t} pair{r[1]} {'LONG ' if r[2] else 'SHORT'} lev{r[3]} coll {r[4]:,.2f} "
          f"{r[5]}->{r[6]} gross {r[7]:+,.2f} net {r[8]:+,.2f} sl={r[9]} tp={r[10]}")

# book reads x3 (>60s apart)
print("\n=== whale book x3 (>60s apart) ===")
for i in range(3):
    b = jget(f"https://core.avantisfi.com/user-data?trader={WHALE}")
    pos = b.get("positions", []) if isinstance(b, dict) else None
    print(f"read{i} {datetime.datetime.now(datetime.UTC).strftime('%H:%M:%SZ')}: positions={len(pos) if pos is not None else 'FAIL'}",
          json.dumps(pos[:2])[:400] if pos else "")
    if i < 2:
        subprocess.run(["sleep", "65"])
print("DONE")
