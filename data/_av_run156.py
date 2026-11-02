#!/usr/bin/env python3
"""run#156 Veranta/Avantis agent-activity monitor. Window = run#153 tip (53412146) -> now."""
import json, subprocess, collections, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
PREV_TIP = 53419341
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
DELEG_IMPL = "0x5884bff4876c979271e65d2fea8d0cf3bf6e6ccc"  # src/Delegate.sol:Delegate 7702 impl (run#151 trigger j)
CHUNK = 9000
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


def chunked(addr, frm, to, topics=None, chunk=CHUNK):
    out, errs = [], 0
    f = frm
    while f <= to:
        t = min(f + chunk - 1, to)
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


CODED = {}


def rawcode(a):
    cd = rpc("eth_getCode", [a, "latest"])
    return (cd.get("result") or "") if cd else ""


def codeclass(a):
    if a in CODED:
        return CODED[a]
    code = rawcode(a)
    if code.startswith("0xef0100"):
        cc = "7702->0x" + code[8:48]
    elif code == "0x" or code == "":
        cc = "PURE_EOA"
    else:
        cc = "contract len=%d" % ((len(code) - 2) // 2)
    CODED[a] = cc
    return cc


def blkts(bn):
    d = rpc("eth_getBlockByNumber", [hex(bn), False])
    if d and d.get("result"):
        ts = hx(d["result"]["timestamp"])
        return datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime("%H:%M:%SZ")
    return "?"


print(f"=== run#156 {NOW} ===")
tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("PREV_TIP", PREV_TIP, "TIP", tip, "delta", (tip - PREV_TIP) if tip else "?")
span = tip - PREV_TIP + 1

r, errs = chunked(ROUTER, PREV_TIP, tip)
print(f"ROUTER_WINDOW logs={len(r)} per1k={round(len(r)/span*1000,1) if span else 0} chunk_errors={errs}")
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
DESIG = sorted({cc for a, cnt, cc in send if cc.startswith("7702->")})
print("DESIGNATORS(top14):", DESIG)

# ---- 7702 impl code probe (fixes run#151 'impls WITHOUT code' artifact) ----
print("IMPL CODE PROBE (designator targets this window + Delegate.sol impl):")
impls = set()
for cc in DESIG:
    impls.add(cc.split("->")[1])
for i in sorted(impls):
    code = rawcode(i)
    n = (len(code) - 2) // 2
    tag = "EMPTY(0x)" if n == 0 else f"{n} bytes"
    print(f"   {i} {tag}")

# ---- Delegate.sol impl (0x5884bff4) traffic check (run#151 trigger j) ----
print("DELEG_IMPL", DELEG_IMPL)
dcode = rawcode(DELEG_IMPL)
print(f"   code bytes={(len(dcode)-2)//2}")
dl, dlerr = chunked(DELEG_IMPL, PREV_TIP, tip)
print(f"   direct-log hits(window)={len(dl)} chunk_errors={dlerr}")
seen = 0
for a, cnt, cc in send:
    if cc.endswith(DELEG_IMPL[2:]):
        seen += cnt
print(f"   designator-with-this-impl in top14 events={seen}")

# ---- MOI decode over last ~12h ----
w_from = tip - 21600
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
print("MOI_12h", len(rows), "chunk_errors", e3)

print("VENUE 12h HOURLY (blocks/1800=1h):")
buck = collections.defaultdict(lambda: [0, 0.0, 0.0])
for blk, coll, tr, pair, buy, lev, entry, tx in rows:
    h = (tip - blk) // 1800
    b = buck[h]
    b[0] += 1
    b[1] += coll
    b[2] = max(b[2], coll)
for h in range(11, -1, -1):
    b = buck.get(h)
    print(f"   {h}h ago: n={b[0]:>4} coll_sum={b[1]:>14,.2f} maxcoll={b[2]:>12,.2f}" if b else f"   {h}h ago: n=   0")

print("ROBUSTNESS 7702 share by window:")
uniq = {r2[2] for r2 in rows}
for a in uniq:
    codeclass(a)
for hrs in (1, 2, 4, 8, 12):
    sub = [r2 for r2 in rows if r2[0] >= tip - hrs * 1800]
    if not sub:
        print(f"  {hrs}h: n=0")
        continue
    n7702 = len([r2 for r2 in sub if CODED.get(r2[2], '').startswith("7702->")])
    nondust = [r2 for r2 in sub if r2[1] > 5]
    nd7702 = len([r2 for r2 in nondust if CODED.get(r2[2], '').startswith("7702->")])
    print(f"  {hrs}h: tot={len(sub)} 7702={round(n7702/len(sub)*100,1)}% "
          f"| non-dust(>5 USDC)={len(nondust)} of which 7702={round(nd7702/max(len(nondust),1)*100,1)}%")

print("MOI OPENS >= 50000 collateral (12h):")
for blk, coll, tr, pair, buy, lev, entry, tx in [x for x in rows if x[1] >= 50000]:
    print(f"   blk {blk} {blkts(blk)} | {coll:>12,.2f} | pair {pair} | {'LONG' if buy else 'SHORT'} | lev {lev:g} | {tr} | {tx[:22]}")
print("MOI OPENS 5000-50000 collateral (12h):")
for blk, coll, tr, pair, buy, lev, entry, tx in [x for x in rows if 5000 <= x[1] < 50000]:
    print(f"   blk {blk} {blkts(blk)} | {coll:>10,.2f} | pair {pair} | {'LONG' if buy else 'SHORT'} | lev {lev:g} | {tr} | {tx[:22]}")

agg = collections.defaultdict(lambda: [0, 0.0, 0.0, set(), set(), 0])
for blk, coll, tr, pair, buy, lev, entry, tx in rows:
    if blk < tip - 7200:
        continue
    a = agg[tr]
    a[0] += 1
    a[1] += coll
    a[2] = max(a[2], coll)
    a[3].add(pair)
    a[4].add(round(lev, 1))
    a[5] = max(a[5], blk)
print("TOP 4h TRADERS by count:")
for tr, a in sorted(agg.items(), key=lambda x: -x[1][0])[:16]:
    print(f"   {tr} n={a[0]:>3} sum={a[1]:>10,.2f} max={a[2]:>9,.2f} lastblk={a[5]} pairs={sorted(a[3])[:10]} levs={sorted(a[4])[:8]} {CODED.get(tr,'?')}")
n7702_4h = sum(a[0] for tr, a in agg.items() if CODED.get(tr, '').startswith("7702->"))
tot4h = sum(a[0] for a in agg.values())
print(f"MOI_4h total={tot4h} from_7702={n7702_4h} ({round(n7702_4h/max(tot4h,1)*100,1)}%)")

wev = [e for e in r if len(e.get("topics") or []) > 1 and str(e["topics"][1]).lower().endswith(WHALE[2:].lower())]
print("WHALE(GOLD DESK) ROUTER EVENTS(window)", len(wev))
for e in wev[:20]:
    bn = hx(e["blockNumber"])
    print(f"   blk {bn} {blkts(bn)} topic0={e['topics'][0][:14]} tx={e['transactionHash'][:22]}")
outs, e1 = chunked(USDC, PREV_TIP, tip, [XFER, "0x000000000000000000000000" + WHALE[2:].lower()])
ins, e2 = chunked(USDC, PREV_TIP, tip, [XFER, None, "0x000000000000000000000000" + WHALE[2:].lower()])
print(f"WHALE_USDC out={len(outs)} in={len(ins)} rowner={len(outs)+len(ins)}")

for f in ["0x6aeea90d8e4bd8148188d649f313eb2d897d5667",
          "0x7032223c02a92d36c6da93c3d4fef41c38f7494c",
          "0x0915deb3ad5b7ca1c7e8b4d4074463a82eac3421",
          WHALE]:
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
print("DONE")
