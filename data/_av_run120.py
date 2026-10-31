#!/usr/bin/env python3
"""run#120 Avantis/Veranta agent-activity monitor. Window = run#119 tip (53282835) -> now."""
import json, subprocess, collections, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
VAULT = "0xe9fB8C70"
PREV_TIP = 53282835
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
NOW = datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M UTC")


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


def codeclass(a):
    cd = rpc("eth_getCode", [a, "latest"])
    code = (cd.get("result") or "") if cd else ""
    if code.startswith("0xef0100"):
        return "7702->0x" + code[8:48]
    if code == "0x":
        return "PURE_EOA"
    return "contract len=%d" % ((len(code) - 2) // 2)


def blkts(bn):
    d = rpc("eth_getBlockByNumber", [hex(bn), False])
    if d and d.get("result"):
        ts = hx(d["result"]["timestamp"])
        return datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime("%H:%M:%SZ")
    return "?"


print(f"=== run#120 {NOW} ===")
tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("PREV_TIP", PREV_TIP, "TIP", tip, "delta", (tip - PREV_TIP) if tip else "?")
span = tip - PREV_TIP + 1

# ---- router window ----
r, errs = chunked(ROUTER, PREV_TIP, tip)
print(f"ROUTER_WINDOW logs={len(r)} per1k={round(len(r)/span*1000,1)} chunk_errors={errs}")
c = collections.Counter(((e.get("topics") or []) + [None, None])[1] for e in r)
print("TOP_SENDERS(topic1 = trader):")
send = []
for t1, cnt in c.most_common(14):
    if not t1:
        continue
    a = "0x" + t1[-40:]
    cc = codeclass(a)
    send.append((a, cnt, cc))
    print("   ", a, cnt, cc)
implA = sum(cnt for a, cnt, cc in send if "5af42746" in cc)
tot = sum(cnt for a, cnt, cc in send)
print(f"IMPL_A(top5af42746) share of top14 = {round(implA/tot*100,1) if tot else 0}%  ({implA}/{tot})")
designators = sorted({cc for a, cnt, cc in send if cc.startswith("7702->")})
print("DESIGNATORS(top14):", designators)

# ---- MOI decode over last ~4h ----
w_from = max(0, tip - 7200)
moi, e3 = chunked(ROUTER, w_from, tip, [MOI])
rows = []
for e in moi:
    data = e.get("data", "0x")[2:]
    w = [data[i:i + 64] for i in range(0, len(data), 64)]
    if len(w) < 12:
        continue
    coll = int(w[6], 16) / 1e6
    lev = int(w[7], 16) / 1e10
    pair = int(w[0], 16)
    buy = int(w[1], 16)
    entry = int(w[11], 16) / 1e10
    t1 = (e.get("topics") or [None, None])[1]
    trader = "0x" + t1[-40:] if t1 else "?"
    rows.append((hx(e["blockNumber"]), coll, trader, pair, buy, lev, entry, e["transactionHash"]))
rows.sort()
print("MOI_COUNT_4h", len(rows))
print("MOI OPENS >= 50000 collateral, newest last:")
for blk, coll, tr, pair, buy, lev, entry, tx in [x for x in rows if x[1] >= 50000]:
    print(f"   blk {blk} {blkts(blk) if blk>PREV_TIP else ''} | {coll:>12,.2f} | pair {pair} | {'LONG' if buy else 'SHORT'} | lev {lev:g} | entry {entry:g} | {tr} | {tx[:22]}")
print("ALL MOI by trader over 4h (count, max coll), top 20 by max:")
agg = {}
for blk, coll, tr, pair, buy, lev, entry, tx in rows:
    a = agg.setdefault(tr, {"n": 0, "max": 0, "pairs": set(), "levs": set(), "last": 0})
    a["n"] += 1
    a["max"] = max(a["max"], coll)
    a["pairs"].add(pair)
    a["levs"].add(round(lev, 1))
    a["last"] = max(a["last"], blk)
for tr, a in sorted(agg.items(), key=lambda x: -x[1]["max"])[:20]:
    print(f"   {tr} n={a['n']} max={a['max']:>12,.2f} lastblk={a['last']} pairs={sorted(a['pairs'])[:12]} levs={sorted(a['levs'])}")

# ---- whale ----
wev = [e for e in r if len(e.get("topics") or []) > 1 and str(e["topics"][1]).lower().endswith(WHALE[2:].lower())]
print("WHALE_ROUTER_EVENTS(window)", len(wev))
for e in wev[:20]:
    bn = hx(e["blockNumber"])
    print(f"   blk {bn} {blkts(bn)} topic0={e['topics'][0][:14]} tx={e['transactionHash'][:22]}")
outs, e1 = chunked(USDC, PREV_TIP, tip, [XFER, "0x000000000000000000000000" + WHALE[2:].lower()])
ins, e2 = chunked(USDC, PREV_TIP, tip, [XFER, None, "0x000000000000000000000000" + WHALE[2:].lower()])
print(f"WHALE_USDC out={len(outs)} in={len(ins)} rowner={len(outs)+len(ins)}")
o_sum = i_sum = 0
for e in outs + ins:
    bn = hx(e["blockNumber"])
    amt = int(e["data"], 16) / 1e6
    if e in outs:
        o_sum += amt
    else:
        i_sum += amt
    print("   ", "OUT" if e in outs else "IN ", bn, blkts(bn), round(amt, 2), e["transactionHash"][:22])
print(f"WHALE_USDC_WINDOW out_sum={o_sum:,.2f} in_sum={i_sum:,.2f} net={i_sum-o_sum:,.2f}")

# ---- fleet book ----
for f in ["0x6aeea90d8e4bd8148188d649f313eb2d897d5667",
          "0x7032223c02a92d36c6da93c3d4fef41c38f7494c",
          "0x0915deb3ad5b7ca1c7e8b4d4074463a82eac3421"]:
    d = None
    for _ in range(3):
        p = subprocess.run(["curl", "-s", "--max-time", "25", "-A", "Mozilla/5.0",
                            f"https://core.avantisfi.com/user-data?trader={f}"], capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
            break
        except Exception:
            continue
    if isinstance(d, dict):
        pos = d.get("positions", [])
        print(f"BOOK {f[:10]} pos={len(pos)} coll={sum(int(x['collateral'])/1e6 for x in pos):,.2f} "
              f"pairs={sorted(set(x['pairIndex'] for x in pos))[:14]}")
    else:
        print(f"BOOK {f[:10]} read failed")
d = None
for _ in range(3):
    p = subprocess.run(["curl", "-s", "--max-time", "25", "-A", "Mozilla/5.0",
                        f"https://core.avantisfi.com/user-data?trader={WHALE}"], capture_output=True, text=True)
    try:
        d = json.loads(p.stdout)
        break
    except Exception:
        continue
if isinstance(d, dict):
    pos = d.get("positions", [])
    print(f"BOOK whale pos={len(pos)} coll={sum(int(x['collateral'])/1e6 for x in pos):,.2f} "
          f"pairs={sorted(set(x['pairIndex'] for x in pos))[:14]}")
else:
    print("BOOK whale read failed")

# ---- MOI trader classification (agent-rail metric) ----
print("MOI TRADER CLASSES (4h window), top 12 by count:")
cls_agg = {}
for tr, a in sorted(agg.items(), key=lambda x: -x[1]["n"])[:12]:
    cc = codeclass(tr)
    cls_agg.setdefault(cc, [0, 0])
    cls_agg[cc][0] += 1
    cls_agg[cc][1] += a["n"]
    print(f"   {tr} n={a['n']} max={a['max']:>12,.2f} pair={sorted(a['pairs'])[:6]} levs={sorted(a['levs'])[:6]} -> {cc}")
print("CLASSOF_TOP12:", {k: v for k, v in cls_agg.items()})
n7702 = sum(a["n"] for tr, a in agg.items() if codeclass(tr).startswith("7702->"))
print(f"MOI_4h total={len(rows)} from_7702={n7702} ({round(n7702/len(rows)*100,1) if rows else 0}%)")
print("MOI OPENS 5000-50000 collateral (non-whale middle band):")
for blk, coll, tr, pair, buy, lev, entry, tx in [x for x in rows if 5000 <= x[1] < 50000]:
    print(f"   blk {blk} | {coll:>10,.2f} | pair {pair} | {'LONG' if buy else 'SHORT'} | lev {lev:g} | {tr} | {tx[:22]}")
