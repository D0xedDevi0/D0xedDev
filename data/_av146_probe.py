#!/usr/bin/env python3
"""run#146 probes: (1) whale position full state + BTC context price,
(2) 24h trader census w/ CSW detection (cheap, MOI-based),
(3) trigger (j): is Veranta's official delegationTemplate 0x92F8ab16 used on-chain?
"""
import json, subprocess, collections, datetime, time

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
TEMPLATE = "0x92f8ab16f6322a11d9f629baf081094c22a3a362"
CSW_IMPL = "0x00000110dcdedc9581cb5ecb8467282f2926534d"
IMPL_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc"


def curl(url, payload, timeout=30):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(m, p, tries=4, pause=0.4):
    for _ in range(tries):
        d = curl(RPC, {"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
        if d and ("result" in d or "error" in d):
            return d
        time.sleep(pause)
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def chunked(addr, frm, to, topics=None, step=9999):
    out, errs = [], 0
    f = frm
    while f <= to:
        t = min(f + step, to)
        params = {"address": addr, "fromBlock": hex(f), "toBlock": hex(t)}
        if topics:
            params["topics"] = topics
        d = rpc("eth_getLogs", [params])
        if d is None or "error" in d or d.get("result") is None:
            errs += 1
        else:
            out.extend(d["result"])
        f = t + 1
    return out, errs


def jsonget(url, timeout=30):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-A", "Mozilla/5.0", url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("=== run#146 PROBE", datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M UTC"), "tip", tip, "===", flush=True)

# ---------- (1) WHALE full position state ----------
print("\n--- WHALE 0xa0EFAf3b core/user-data (positions + orders) ---", flush=True)
for attempt in range(3):
    d = jsonget(f"https://core.avantisfi.com/user-data?trader={WHALE}")
    if isinstance(d, dict):
        break
    time.sleep(2)
if isinstance(d, dict):
    pos = d.get("positions", [])
    print("positions:", len(pos), flush=True)
    for p in pos:
        print(json.dumps(p, default=str)[:700], flush=True)
    for k in ("limitOrders", "orders", "pendingOrders", "priceTriggers"):
        v = d.get(k)
        if v:
            print(k, json.dumps(v, default=str)[:900], flush=True)
    # any key that smells like orders/triggers
    print("KEYS:", sorted(d.keys()), flush=True)
else:
    print("WHALE READ FAILED", flush=True)

# ---------- (1b) BTC price context ----------
print("\n--- BTC spot context (avantis data API) ---", flush=True)
bt = None
for u in ["https://data.avantisfi.com/v2/trading",
          "https://api.coinbase.com/v2/prices/BTC-USD/spot"]:
    j = jsonget(u, 25)
    if isinstance(j, dict) and j:
        s = json.dumps(j, default=str)
        print(u, "->", s[:400], flush=True)
        if bt is None and "BTC" in s:
            bt = s
    else:
        print(u, "-> fail", flush=True)

# ---------- (2) 24h trader census + CSW detect ----------
print("\n--- 24h TRADER CENSUS (MOI) + CSW detect ---", flush=True)
moi, e1 = chunked(ROUTER, tip - 43200, tip, [MOI])
print(f"MOI logs 24h: {len(moi)} errs {e1}", flush=True)
rows = []
for e in moi:
    data = e.get("data", "0x")[2:]
    w = [data[i:i + 64] for i in range(0, len(data), 64)]
    if len(w) < 12:
        continue
    t1 = (e.get("topics") or [None, None])[1]
    trader = "0x" + t1[-40:] if t1 else "?"
    rows.append((hx(e["blockNumber"]), trader, int(w[6], 16) / 1e6, int(w[0], 16)))
cnt = collections.Counter(r[1] for r in rows)
print("distinct traders 24h:", len(cnt), flush=True)
tot24 = len(rows)
total_coll = sum(r[2] for r in rows)

csws, templ, codes = [], [], {}
for i, (a, n) in enumerate(cnt.most_common()):
    d = rpc("eth_getCode", [a, "latest"])
    code = (d.get("result") or "") if d else ""
    ln = (len(code) - 2) // 2
    if code.startswith("0xef0100"):
        des = code[8:48].lower()
        codes[a] = "7702->0x" + des
        if des == TEMPLATE[2:]:
            templ.append(a)
    elif code == "0x":
        codes[a] = "PURE_EOA"
    else:
        codes[a] = f"contract len={ln}"
        if ln == 61:
            s = rpc("eth_getStorageAt", [a, IMPL_SLOT, "latest"])
            impl = ((s or {}).get("result") or "").lower()
            if impl.endswith(CSW_IMPL[2:]):
                csws.append(a)
                codes[a] = "CSW proxy"
    time.sleep(0.02)

agg = collections.defaultdict(lambda: [0, 0.0, 0.0, set(), 0])
for blk, tr, coll, pair in rows:
    a = agg[tr]
    a[0] += 1
    a[1] += coll
    a[2] = max(a[2], coll)
    a[3].add(pair)
    a[5 - 1] = max(a[4], blk)

print(f"\n*** CSW COHORT (61B proxy + CSW impl): {len(csws)} ***", flush=True)
cev = sum(agg[c][0] for c in csws)
ccoll = sum(agg[c][1] for c in csws)
print(f"CSW share of 24h MOI: {cev}/{tot24} = {round(cev/max(tot24,1)*100,1)}%  collateral {ccoll:,.2f} of {total_coll:,.2f}", flush=True)
for c in sorted(csws, key=lambda x: -agg[x][0]):
    a = agg[c]
    print(f"   {c} n24h={a[0]:>4} sum={a[1]:>10,.2f} max={a[2]:>9,.2f} lastblk={a[4]} pairs={sorted(a[3])[:8]}", flush=True)

print(f"\n*** trigger(j): accounts delegating to Veranta's OWN delegationTemplate {TEMPLATE}: {len(templ)} ***", flush=True)
for a in templ[:20]:
    print("   ", a, "n24h=", agg[a][0], flush=True)
# also: is the template itself a contract, and any delegate-set naming
d = rpc("eth_getCode", [TEMPLATE, "latest"])
print("template code len:", ((len((d or {}).get('result') or '') - 2) // 2), flush=True)

# designator histogram across 24h traders
hist = collections.Counter(codes.values())
print("\n--- designator histogram (24h traders) ---", flush=True)
for k, v in hist.most_common(15):
    print(f"   {k}: {v}", flush=True)
print("DONE", flush=True)
