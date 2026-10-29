#!/usr/bin/env python3
"""run#91: Avantis agent-activity monitor. Window = run#90 tip (53156971) -> now."""
import json, subprocess, collections, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
TSTORE = "0x8a311D7048c35985aa31C131B9A13e03a5f7422d"
VAULT = "0xe9fB8C70aF1b99F2Baaa07Aa926FCf3d237348DD"
PREV_TIP = 53156971
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
FLEET_IMPL = "5af42746a8af42d8a4708df238c53f1f71abf0e0"
NOW = datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M UTC")
PADW = "0x000000000000000000000000" + WHALE[2:].lower()


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(method, params, tries=4):
    for i in range(tries):
        d = curl(RPC, {"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
        if d and ("result" in d or "error" in d):
            return d
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def chunked(addr, frm, to, topics=None):
    out, errs = [], 0
    f = frm
    while f <= to:
        t = min(f + 998, to)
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


def api_get(url, tries=3):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "30", "-A", "Mozilla/5.0", url], capture_output=True, text=True)
        try:
            return json.loads(p.stdout)
        except Exception:
            continue
    return None


def codeclass(a):
    cd = rpc("eth_getCode", [a, "latest"])
    code = (cd.get("result") or "") if cd else ""
    if code.startswith("0xef0100"):
        return "7702->0x" + code[8:48]
    if code == "0x":
        return "PURE_EOA"
    return "contract len=%d" % ((len(code) - 2) // 2)


print(f"=== run#91 {NOW} ===")
tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("PREV_TIP", PREV_TIP, "TIP", tip, "delta", (tip - PREV_TIP) if tip else "?")
span = tip - PREV_TIP + 1
print("SPAN_BLOCKS", span)

# ---------- 1. whale position API ----------
wh = None
for i in range(3):
    d = api_get(f"https://core.avantisfi.com/user-data?trader={WHALE}")
    if d is not None:
        wh = d
        break
print("WHALE_API:", json.dumps(wh)[:1500] if wh is not None else "NONE")

# ---------- 2. whale USDC ledger ----------
if tip:
    outs, e1 = chunked(USDC, PREV_TIP, tip, [XFER, PADW])
    ins, e2 = chunked(USDC, PREV_TIP, tip, [XFER, None, PADW])
    print(f"WHALE_USDC out_events={len(outs)} in_events={len(ins)} errs=({e1},{e2})")
    rows = []
    for e in outs:
        cp = "0x" + e["topics"][2][-40:]
        rows.append((hx(e["blockNumber"]), "OUT", cp, int(e["data"], 16) / 1e6, e["transactionHash"]))
    for e in ins:
        cp = "0x" + e["topics"][1][-40:]
        rows.append((hx(e["blockNumber"]), "IN ", cp, int(e["data"], 16) / 1e6, e["transactionHash"]))
    rows.sort()
    for b, d, cp, amt, tx in rows:
        print(f"   {d} blk {b} {amt:>14,.2f} USDC  cp {cp}  tx {tx[:20]}")

# ---------- 3. router window ----------
if tip:
    r, errs = chunked(ROUTER, PREV_TIP, tip)
    print(f"ROUTER_WINDOW logs={len(r)} per1k={round(len(r)/span*1000,1)} chunk_errors={errs}")
    bysig = collections.Counter((e.get("topics") or ["?"])[0] for e in r)
    print("BY_SIG:", json.dumps(dict(bysig.most_common(14))))
    c = collections.Counter(((e.get("topics") or []) + [None, None])[1] for e in r)
    print("TOP_SENDERS(raw topic1, may be relayer):")
    for t1, cnt in c.most_common(16):
        if not t1:
            continue
        print("   ", "0x" + t1[-40:], cnt)
    # whale as topic1 in window
    wev = [e for e in r if len(e.get("topics") or []) > 1 and str(e["topics"][1]).lower().endswith(WHALE[2:].lower())]
    print("WHALE_ROUTER_EVENTS(topic1)", len(wev))

    # ---------- 4. MOI decode (calibrated: w0 pair, w1 buy, w3 ts, w6 coll/1e10, w7=w8 lev/1e10, w11 entry/1e10) ----------
    moi, e3 = chunked(ROUTER, PREV_TIP, tip, [MOI])
    rows = []
    for e in moi:
        data = e.get("data", "0x")[2:]
        w = [data[i:i+64] for i in range(0, len(data), 64)]
        if len(w) < 12:
            continue
        coll = int(w[6], 16) / 1e10
        lev = int(w[7], 16) / 1e10
        pair = int(w[0], 16)
        buy = int(w[1], 16)
        entry = int(w[11], 16) / 1e10
        t1 = (e.get("topics") or [None, None])[1]
        trader = "0x" + t1[-40:] if t1 else "?"
        rows.append((coll, trader, pair, buy, lev, entry, e["transactionHash"], hx(e["blockNumber"])))
    rows.sort(key=lambda x: -x[0])
    print("MOI_COUNT", len(rows))
    print("TOP MOI OPENS (collateral):")
    for coll, tr, pair, buy, lev, entry, tx, blk in rows[:14]:
        print(f"   {coll:>12,.2f} | pair {pair} | {'LONG' if buy else 'SHORT'} | lev {lev:g} | entry {entry:g} | {tr} | blk {blk}")
    over = [x for x in rows if x[0] >= 50000]
    print("OPENS >=50K collateral:", len(over), [(f"{c:,.0f}", p, t) for c, t, p, *_ in over[:6]])
    # whale opens
    wo = [x for x in rows if x[1].lower() == WHALE.lower()]
    print("WHALE_MOI_OPENS", len(wo), [(f"{c:,.2f}", p, "L" if b else "S", f"{lv:g}x", e) for c, t, p, b, lv, e, *_ in wo])
    # pair 132
    p132 = [x for x in rows if x[2] == 132]
    print("PAIR132_MOI", len(p132), "senders", collections.Counter(x[1] for x in p132).most_common(5))

# ---------- 5. top sender census newest 998 ----------
if tip:
    r1k, _ = chunked(ROUTER, tip - 997, tip)
    c = collections.Counter(((e.get("topics") or []) + [None, None])[1] for e in r1k)
    print("TOP_SENDERS_1k (with code class):")
    fleet = []
    for t1, cnt in c.most_common(14):
        if not t1:
            continue
        a = "0x" + t1[-40:]
        cl = codeclass(a)
        print("   ", a, cnt, cl)
        if FLEET_IMPL in cl:
            fleet.append(a)
    print("FLEET_1k:", fleet)
    # fleet share over full window
    fr = collections.Counter()
    for e in r:
        t1 = ((e.get("topics") or []) + [None, None])[1]
        if t1:
            a = "0x" + t1[-40:]
            fr[a] += 1
    print("WINDOW_TOP_SENDERS(with class):")
    for a, cnt in fr.most_common(20):
        print("   ", a, cnt, codeclass(a))

# ---------- 6. data API OI + pairs ----------
d = api_get("https://data.avantisfi.com/v2/trading")
if d:
    try:
        pi = d.get("pairInfos") or {}
        tot = 0
        n = 0
        for k, p in pi.items():
            n += 1
            tot += float(p.get("oiLong", 0) or 0) + float(p.get("oiShort", 0) or 0)
        print("OI total ~", round(tot, 1), "npairs", n)
    except Exception as ex:
        print("OI parse err", ex, json.dumps(d)[:300])

# ---------- 7. gold ----------
g = api_get("https://api.gold-api.com/price/XAU")
print("GOLD:", json.dumps(g)[:200])
