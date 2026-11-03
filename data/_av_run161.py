#!/usr/bin/env python3
"""run#161 (02:00Z Nov 03): window MOI scan, standing-trigger wallets, whale silence/book, schedules."""
import json, subprocess, datetime, collections, time, sys

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
FROM = 53433819          # run#159 tip (last full-scan base); run#160 window
WHALE_SCAN_FROM = 53433819
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
WATCH = ["0x0915deb3", "0x0deea195", "0x055a36e1", "0x471801ab", "0x6aeea90d", "0x7032223c", "0x5884bff4", "0x0f641a30"]


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(m, p, tries=5):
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
        TS[bn] = datetime.datetime.fromtimestamp(hx(d["result"]["timestamp"]), datetime.UTC).strftime("%m-%dT%H:%M:%SZ") if d and d.get("result") else "?"
    return TS[bn]


def getlogs(frm, to, topics=None):
    out, f, errs = [], frm, 0
    while f <= to:
        t = min(f + 9000, to)
        q = {"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t)}
        if topics:
            q["topics"] = topics
        d = rpc("eth_getLogs", [q])
        if d and d.get("result") is not None:
            out.extend(d["result"])
        else:
            errs += 1
        f = t + 1
    return out, errs


def dec(e):
    w = [int(e["data"][2:][i:i + 64], 16) for i in range(0, len(e["data"][2:]), 64)]
    tr = ("0x" + e["topics"][1][-40:]).lower() if len(e["topics"]) > 1 else "?"
    pair = w[0] if w else None
    isbuy = w[4] if len(w) > 4 else None
    coll = w[6] / 1e6 if len(w) > 6 else 0
    lev = w[7] / 1e10 if len(w) > 7 else 0
    return tr, pair, isbuy, coll, lev


now = datetime.datetime.now(datetime.UTC).strftime("%H:%M:%SZ")
print(f"=== run#161 verify {now} ===")
tip = hx(rpc("eth_blockNumber", [])["result"])
print("TIP", tip, ts(tip), "| scan from", FROM, f"(delta {tip-FROM})")

logs, errs = getlogs(FROM, tip, [MOI])
print("MOI events in window:", len(logs), "chunkErrors:", errs)

big = []
for e in logs:
    tr, pair, isbuy, coll, lev = dec(e)
    if coll >= 20000:
        big.append((hx(e["blockNumber"]), tr, pair, coll, lev, isbuy))
big.sort()
print("\nMOI collateral >= 20K in window:")
for b, tr, pair, coll, lev, isbuy in big:
    print(f"  blk {b} {ts(b)} {tr} pair{pair} coll {coll:,.2f} lev {lev} buy={isbuy}")
print("MOI >= 50K count:", sum(1 for x in big if x[3] >= 50000),
      "| distinct >=50K wallets:", len({x[1] for x in big if x[3] >= 50000}))

agg = collections.defaultdict(lambda: {"n": 0, "sum": 0.0, "max": 0.0, "pairs": set(), "levs": set()})
for e in logs:
    tr, pair, isbuy, coll, lev = dec(e)
    a = agg[tr]
    a["n"] += 1
    a["sum"] += coll
    a["max"] = max(a["max"], coll)
    a["pairs"].add(pair)
    a["levs"].add(round(lev, 1))
print("\nTOP wallets by MOI count (window):")
for tr, a in sorted(agg.items(), key=lambda kv: -kv[1]["n"])[:12]:
    print(f"  {tr} n={a['n']} sum={a['sum']:,.2f} max={a['max']:,.2f} pairs={sorted(x for x in a['pairs'] if x is not None)} levs={sorted(x for x in a['levs'] if x)}")

print("\n=== standing-trigger wallets (window) ===")
for pre in WATCH:
    hits = [e for e in logs if any(pre[2:] in (t or "").lower() for t in e["topics"][1:])]
    if not hits:
        print(f"  {pre}: 0 MOI events")
        continue
    tot = mx = 0.0
    pairs = set()
    for e in hits:
        tr, pair, isbuy, c, lev = dec(e)
        tot += c
        mx = max(mx, c)
        pairs.add(pair)
    print(f"  {pre}: n={len(hits)} sum={tot:,.2f} maxclip={mx:,.2f} pairs={sorted(x for x in pairs if x is not None)}")

# --- WHALE: any router activity (all topics) ---
print(f"\n=== WHALE router activity since blk {WHALE_SCAN_FROM} ===")
wlogs, werr = getlogs(WHALE_SCAN_FROM, tip)
print("whale router logs:", len(wlogs), "errs:", werr)
seen_topics = collections.Counter()
for e in wlogs:
    seen_topics[e["topics"][0][:18]] += 1
    tr, pair, isbuy, coll, lev = dec(e)
    if tr == WHALE.lower():
        print(f"  MATCH blk {hx(e['blockNumber'])} {ts(hx(e['blockNumber']))} topic0 {e['topics'][0][:18]} pair{pair} coll {coll:,.2f}")
print("topic0 histogram:", dict(seen_topics))
print("(no MATCH lines above = whale silent in-window)")

# --- pair schedules ---
print("\n=== pair schedules ===")
d = jget("https://data.avantisfi.com/v2/trading")
if d and d.get("pairInfos"):
    for k, v in d["pairInfos"].items():
        att = (v.get("feed") or {}).get("attributes") or {}
        sym = att.get("symbol", "")
        if any(s in sym for s in ("XAU", "XAG", "SHOP", "QQQ", "SPX", "BTC")):
            print(f"  pair{k} {sym} isOpen={att.get('isOpen')} nextOpen={att.get('nextOpen')} maxLev={v.get('maxLeverage')} sched={att.get('schedule')}")
    print("  pairCount", len(d["pairInfos"]))
    # total OI if present
    toi = d.get("totalOpenInterest") or d.get("pairInfos")
    try:
        tot = sum(float((v.get("openInterestLong") or 0)) + float((v.get("openInterestShort") or 0)) for v in d["pairInfos"].values())
        print(f"  summed OI (long+short over pairs): {tot:,.2f}")
    except Exception as ex:
        print("  OI sum skipped:", ex)

print("\n=== WHALE book (x2) ===")
for i in range(2):
    b = jget(f"https://core.avantisfi.com/user-data?trader={WHALE}")
    print(f"  read{i+1} {datetime.datetime.now(datetime.UTC).strftime('%H:%M:%SZ')} positions={len(b['positions']) if b else None} limitOrders={len(b.get('limitOrders',[])) if b else None}")
    if b and b.get("positions"):
        for p in b["positions"]:
            print("   ", str(p)[:220])
    if i < 1:
        time.sleep(66)
print("DONE", datetime.datetime.now(datetime.UTC).strftime("%H:%M:%SZ"))
