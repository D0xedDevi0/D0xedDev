#!/usr/bin/env python3
"""run#127b: is 0x74b2cb12 a genuine new-flow ramp? sizing + hourly ramp curve + robustness."""
import json, subprocess, collections, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
TARGET = "0x74b2cb121fc5b057dd66b582dfc263153263104b"


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(method, params, tries=4):
    for _ in range(tries):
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


tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("TIP", tip, datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M UTC"))

# ---- 12h of MOI to build ramp curve + sizing ----
w_from = tip - 21600
moi, e = chunked(ROUTER, w_from, tip, [MOI])
print(f"MOI_12h logs={len(moi)} chunk_errors={e}")

rows = []
for ev in moi:
    data = ev.get("data", "0x")[2:]
    w = [data[i:i + 64] for i in range(0, len(data), 64)]
    if len(w) < 12:
        continue
    coll = int(w[6], 16) / 1e6
    lev = int(w[7], 16) / 1e10
    pair = int(w[0], 16)
    t1 = (ev.get("topics") or [None, None])[1]
    trader = "0x" + t1[-40:] if t1 else "?"
    rows.append((hx(ev["blockNumber"]), coll, trader, pair, lev))
rows.sort()
print("rows", len(rows))

# hourly ramp of TARGET
print("\nTARGET 0x74b2cb12 HOURLY (blocks/1800=1h), last 12h:")
buck = collections.defaultdict(lambda: [0, 0.0, set(), 0.0])
for blk, coll, tr, pair, lev in rows:
    h = (tip - blk) // 1800
    b = buck[h]
    b[0] += 1
    b[1] += coll
    b[2].add(pair)
    b[3] = max(b[3], lev)
for h in range(11, -1, -1):
    b = buck.get(h)
    if b:
        print(f"   {h}h ago: n={b[0]:>3} coll_sum={b[1]:>8,.2f} maxlev={b[3]:>6.1f} pairs={sorted(b[2])[:6]}")
    else:
        print(f"   {h}h ago: n=  0")

tgt = [r for r in rows if r[2] == TARGET]
print(f"\nTARGET 12h: n={len(tgt)} coll_sum={sum(r[1] for r in tgt):,.2f} avg={sum(r[1] for r in tgt)/max(len(tgt),1):.2f}")
sm = [r for r in tgt if r[0] >= tip - 7200]
print(f"TARGET 4h:  n={len(sm)} coll_sum={sum(r[1] for r in sm):,.2f} avg={sum(r[1] for r in sm)/max(len(sm),1):.2f}")
print("TARGET 4h opens sorted by collateral desc (top 12):")
for blk, coll, tr, pair, lev in sorted(sm, key=lambda x: -x[1])[:12]:
    print(f"   blk {blk} coll={coll:>8,.2f} pair={pair} lev={lev:g}")
print("TARGET 4h dust (<5 USDC):", len([r for r in sm if r[1] < 5]), "/", len(sm))
print("TARGET class:", codeclass(TARGET))

# ---- robustness: 7702 share and non-dust share by window ----
print("\nROBUSTNESS (afternoon/evening after 00:00Z mixed):")
for hrs in (1, 2, 4, 8, 12):
    sub = [r for r in rows if r[0] >= tip - hrs * 1800]
    if not sub:
        print(f"  {hrs}h: n=0")
        continue
    n7702 = 0
    for blk, coll, tr, pair, lev in sub:
        pass
    # classify traders once per unique addr
    uniq = {r[2] for r in sub}
    cls = {a: codeclass(a) for a in uniq}
    n7702 = len([r for r in sub if cls[r[2]].startswith("7702->")])
    nondust = [r for r in sub if r[1] > 5]
    nd7702 = len([r for r in nondust if cls[r[2]].startswith("7702->")])
    print(f"  {hrs}h: tot={len(sub)} 7702={len(sub) and round(n7702/len(sub)*100,1)}% "
          f"| non-dust(>5 USDC)={len(nondust)} of which 7702={round(nd7702/max(len(nondust),1)*100,1)}%")

# ---- top traders 4h with sizing sums ----
agg = collections.defaultdict(lambda: [0, 0.0, 0.0, set()])
for blk, coll, tr, pair, lev in rows:
    if blk < tip - 7200:
        continue
    a = agg[tr]
    a[0] += 1
    a[1] += coll
    a[2] = max(a[2], coll)
    a[3].add(pair)
print("\nTOP 4h TRADERS by count (n, coll_sum, max, pairs):")
for tr, a in sorted(agg.items(), key=lambda x: -x[1][0])[:12]:
    print(f"   {tr} n={a[0]:>3} sum={a[1]:>9,.2f} max={a[2]:>8,.2f} pairs={sorted(a[3])[:8]}")
