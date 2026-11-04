#!/usr/bin/env python3
"""run#86: Avantis agent-activity monitor. Window = run#85 tip -> now."""
import json, subprocess, collections, datetime

RPC = "https://base-rpc.publicnode.com"
TENDERLY = "https://base.gateway.tenderly.co"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
PREV_TIP = 53135288
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
NOW = datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M UTC")


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(method, params, url=RPC, tries=4):
    for i in range(tries):
        d = curl(url, {"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
        if d and ("result" in d or "error" in d):
            return d
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def logs(addr, frm, to, topic0=None, rub=None):
    params = {"address": addr, "fromBlock": hex(frm), "toBlock": hex(to)}
    if topic0:
        params["topics"] = [topic0]
    d = rpc("eth_getLogs", [params], rub or RPC)
    if d is None:
        return None
    if "error" in d:
        return ("ERR", d["error"])
    if d.get("result") is None:
        return None
    return d["result"]


def api_get(url, tries=3):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "30", "-A", "Mozilla/5.0", url], capture_output=True, text=True)
        try:
            return json.loads(p.stdout)
        except Exception:
            continue
    return None


print(f"=== run#86 {NOW} ===")

tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("PREV_TIP", PREV_TIP, "TIP", tip, "delta", (tip - PREV_TIP) if tip else "?")

# ---------- 1. whale position (API) ----------
wh = {}
for i in range(3):
    d = api_get(f"https://core.avantisfi.com/user-data?trader={WHALE}")
    if d is not None:
        wh = d
        break
print("WHALE_API:", json.dumps(wh)[:2000])

# ---------- 2. router window (chunked <=998) ----------
if tip:
    r = []
    errs = 0
    frm = PREV_TIP
    while frm <= tip:
        to = min(frm + 998, tip)
        rr = logs(ROUTER, frm, to)
        if rr is None or isinstance(rr, tuple):
            errs += 1
        else:
            r.extend(rr)
        frm = to + 1
    span = tip - PREV_TIP + 1
    print(f"ROUTER_WINDOW blocks {PREV_TIP}..{tip} ({span} blk) logs={len(r)} per1k={round(len(r)/span*1000,1)} chunk_errors={errs}")
    c = collections.Counter(((e.get("topics") or []) + [None, None])[1] for e in r)
    bysig = collections.Counter((e.get("topics") or ["?"])[0] for e in r)
    print("BY_SIG:", json.dumps({k: v for k, v in bysig.most_common(14)}))
    print("TOP_SENDERS:")
    for t1, cnt in c.most_common(20):
        if not t1:
            continue
        print("  ", "0x" + t1[-40:], cnt)

    # whale events in window
    wev = [e for e in r if len(e.get("topics") or []) > 1 and str(e["topics"][1]).lower().endswith(WHALE[2:].lower())]
    print("WHALE_ROUTER_EVENTS", len(wev))
    for e in wev:
        blk = hx(e["blockNumber"])
        data = e.get("data", "0x")[2:]
        words = [data[i:i+64] for i in range(0, len(data), 64)]
        print("   blk", blk, "topic0", e["topics"][0][:12], "tx", e["transactionHash"],
              "words", [int(w, 16) for w in words] if words else [])

    # ---------- 3. fresh-size MOI decode ----------
    moi = []
    frm = PREV_TIP
    while frm <= tip:
        to = min(frm + 998, tip)
        rr = logs(ROUTER, frm, to, topic0=MOI)
        if rr and not isinstance(rr, tuple):
            moi.extend(rr)
        frm = to + 1
    rows = []
    for e in moi:
        data = e.get("data", "0x")[2:]
        w = [data[i:i+64] for i in range(0, len(data), 64)]
        if len(w) < 7:
            continue
        coll = int(w[6], 16) / 1e6
        t1 = (e.get("topics") or [None, None])[1]
        trader = "0x" + t1[-40:] if t1 else "?"
        pair = int(w[0], 16)
        rows.append((coll, trader, pair, e["transactionHash"], hx(e["blockNumber"])))
    rows.sort(reverse=True)
    print("MOI_COUNT", len(rows))
    print("TOP FRESH OPENS (collateral USDC):")
    for coll, tr, pair, tx, blk in rows[:12]:
        print(f"  {coll:>12,.2f} | pair {pair} | {tr} | blk {blk} | tx {tx[:18]}")
    over = [(c, t, p) for c, t, p, *_ in rows if c >= 100000]
    print("OPENS >= 100K collateral:", len(over), over[:5])

# ---------- 4. newest 999 sender census + code class ----------
if tip:
    r = logs(ROUTER, tip - 998, tip)
    if r and not isinstance(r, tuple):
        c = collections.Counter(((e.get("topics") or []) + [None, None])[1] for e in r)
        print("TOP_SENDERS_1k:")
        for t1, cnt in c.most_common(14):
            if not t1:
                continue
            a = "0x" + t1[-40:]
            cd = rpc("eth_getCode", [a, "latest"])
            code = (cd.get("result") or "") if cd else ""
            if code.startswith("0xef0100"):
                info = "7702->0x" + code[8:48]
            elif code == "0x":
                info = "PURE_EOA"
            else:
                info = "contract len=%d" % ((len(code) - 2) // 2)
            print("  ", a, cnt, info)
    else:
        print("TOP_SENDERS_1k: none/err")

# ---------- 5. avantis global data ----------
d = api_get("https://data.avantisfi.com/v2/trading")
if d:
    try:
        pairs = d.get("pairs") or d.get("data") or []
        tot = sum(float(p.get("oiLong", 0) or 0) + float(p.get("oiShort", 0) or 0) for p in pairs) if isinstance(pairs, list) else None
        print("OI total:", tot, "npairs", len(pairs) if isinstance(pairs, list) else "?")
    except Exception as ex:
        print("OI parse err", ex)
    print("AVANTIS_DATA head:", json.dumps(d)[:400])

# ---------- 6. gold spot ----------
g = api_get("https://api.gold-api.com/price/XAU")
print("GOLD:", json.dumps(g)[:200])
