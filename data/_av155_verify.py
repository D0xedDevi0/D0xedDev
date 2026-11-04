#!/usr/bin/env python3
"""run#155 verify: whale 0xa0EFAf3b re-arm at blk 53419306 (pair 21, lev 18, 723,730.53)."""
import json, subprocess, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
BLK = 53419306
NOW = datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M UTC")


def rpc(method, params, tries=5):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "45", "-A", "Mozilla/5.0",
                            "-H", "Content-Type: application/json", "-X", "POST",
                            "--data-binary", json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}),
                            RPC], capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
            if "result" in d or "error" in d:
                return d
        except Exception:
            pass
    return None


def jget(url):
    for _ in range(3):
        p = subprocess.run(["curl", "-s", "--max-time", "30", "-A", "Mozilla/5.0", url],
                           capture_output=True, text=True)
        try:
            return json.loads(p.stdout)
        except Exception:
            continue
    return None


def hx(x):
    return int(x, 16)


print("=== verify run#155", NOW, "===")
tip = hx(rpc("eth_blockNumber", [])["result"])
print("TIP", tip)

# 1) router logs at the whale block
d = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(BLK - 1), "toBlock": hex(tip)}])
logs = d.get("result", []) if d else []
wl = [e for e in logs if len(e["topics"]) > 1 and e["topics"][1].lower().endswith(WHALE[2:].lower())]
print("whale router logs since blk-1:", len(wl))
for e in wl:
    bn = hx(e["blockNumber"])
    ts = hx(rpc("eth_getBlockByNumber", [hex(bn), False])["result"]["timestamp"])
    print(f"  blk {bn} {datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime('%H:%M:%SZ')} "
          f"t0={e['topics'][0]} t2={e['topics'][2] if len(e['topics'])>2 else '-'} tx={e['transactionHash']}")
    data = e["data"][2:]
    words = [data[i:i + 64] for i in range(0, len(data), 64)]
    print("     eventsig", e["topics"][0])
    for i, w in enumerate(words):
        print(f"     w[{i}] hex={w} int={int(w,16)} div1e6={int(w,16)/1e6:,.2f} div1e10={int(w,16)/1e10:g}")

# 2) receipt of the new tx (if any beyond the close tx)
for e in wl:
    txh = e["transactionHash"]
    r = rpc("eth_getTransactionReceipt", [txh])
    res = r.get("result") if r else None
    if not res:
        print("receipt fail", txh); continue
    print(f"=== TX {txh} status={res.get('status')} from={res.get('from')} to={res.get('to')} blk={hx(res['blockNumber'])}")
    for lg in res.get("logs", []):
        t0 = lg["topics"][0]
        t1 = lg["topics"][1] if len(lg["topics"]) > 1 else ""
        print(f"    addr={lg['address']} t0={t0[:20]} t1={t1[:42]} data={lg['data'][:160]}")

# 3) book now
for attempt in range(4):
    d = jget(f"https://core.avantisfi.com/user-data?trader={WHALE}")
    if isinstance(d, dict):
        pos = d.get("positions", [])
        lo = d.get("limitOrders", [])
        print(f"BOOK attempt{attempt} positions={len(pos)} limitOrders={len(lo)} raw_keys={list(d.keys())[:8]}")
        for p in pos:
            print("   POS", json.dumps(p)[:400])
        if pos:
            break
    else:
        print(f"BOOK attempt{attempt} failed -> {str(d)[:120]}")

# 4) pair symbols
dp = jget("https://data.avantisfi.com/v2/trading")
pr = {}
if isinstance(dp, dict):
    pr = dp.get("pairInfos") or {}
print("pairInfos count:", len(pr) if hasattr(pr, '__len__') else "n/a")
for idx in ("21", "116", "115", "20", "13"):
    v = pr.get(idx) if isinstance(pr, dict) else None
    if v:
        try:
            s = v["feed"]["attributes"]["symbol"]
        except Exception:
            s = "?"
        print(f"  pair {idx}: symbol={s} maxLev={v.get('maxLeverage')} "
              f"openFee={v.get('openFeeP')} minPos={v.get('minPositionSizeUsdc')}")

# 5) pairs endpoint (tx-builder)
tb = jget("https://tx-builder.avantisfi.com/pairs")
if isinstance(tb, dict):
    pl = tb.get("pairs") or tb.get("data") or []
    if isinstance(pl, list):
        for p in pl:
            try:
                if int(p.get("pairIndex", -1)) in (21, 116, 115, 20):
                    print("  tb pair", p.get("pairIndex"), p.get("symbol") or p.get("name"),
                          "maxLev", p.get("maxLeverage") or p.get("maxLev"))
            except Exception:
                pass

# 6) MOI status of the new tx
for e in wl:
    txh = e["transactionHash"]
    st = jget(f"https://api.avantisfi.com/v2/market-order-initiated/status/{txh}")
    print(f"MOI status {txh[:20]}: {json.dumps(st)[:400]}")
    break

# 7) USDC legs for the whale in a 200-block window around the open
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
topic = "0x000000000000000000000000" + WHALE[2:].lower()
for direction, topics in (("OUT", [XFER, topic, None]), ("IN", [XFER, None, topic])):
    d = rpc("eth_getLogs", [{"address": USDC, "fromBlock": hex(BLK - 3), "toBlock": hex(tip), "topics": topics}])
    rl = d.get("result", []) if d else []
    print(f"USDC {direction} legs since blk-3: {len(rl)}")
    for e2 in rl:
        amt = int(e2["data"], 16) / 1e6
        other = "0x" + (e2["topics"][2][-40:] if direction == "OUT" else e2["topics"][1][-40:])
        print(f"   blk {hx(e2['blockNumber'])} amt={amt:,.2f} other={other} tx={e2['transactionHash'][:22]}")
print("DONE")
