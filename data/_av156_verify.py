#!/usr/bin/env python3
"""run#156 verify: whale 0xa0EFAf3b pair-21 activity 14:52-16:00Z + live book."""
import json, subprocess, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
FROM = 53420700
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


def ts(bn):
    d = rpc("eth_getBlockByNumber", [hex(bn), False])
    if d and d.get("result"):
        return datetime.datetime.fromtimestamp(hx(d["result"]["timestamp"]), datetime.UTC).strftime("%H:%M:%SZ")
    return "?"


print("=== verify run#156", NOW, "===")
tip = hx(rpc("eth_blockNumber", [])["result"])
print("TIP", tip)

d = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(FROM), "toBlock": hex(tip)}])
logs = d.get("result", []) if d else []
wl = [e for e in logs if len(e["topics"]) > 1 and e["topics"][1].lower().endswith(WHALE[2:].lower())]
print("whale router logs window:", len(wl), " all logs:", len(logs))
for e in wl:
    bn = hx(e["blockNumber"])
    data = e["data"][2:]
    words = [data[i:i + 64] for i in range(0, len(data), 64)]
    print(f"\n  blk {bn} {ts(bn)} t0={e['topics'][0]} t2={e['topics'][2] if len(e['topics'])>2 else '-'} tx={e['transactionHash']}")
    for i, w in enumerate(words):
        print(f"     w[{i}] int={int(w,16)} /1e6={int(w,16)/1e6:,.2f} /1e10={int(w,16)/1e10:g}")

print("\n=== RECEIPTS ===")
for e in wl:
    txh = e["transactionHash"]
    r = rpc("eth_getTransactionReceipt", [txh])
    res = r.get("result") if r else None
    if not res:
        print("receipt fail", txh); continue
    print(f"\nTX {txh} status={res.get('status')} from={res.get('from')} to={res.get('to')} blk={hx(res['blockNumber'])} {ts(hx(res['blockNumber']))}")
    for lg in res.get("logs", []):
        t0 = lg["topics"][0]
        t1 = lg["topics"][1] if len(lg["topics"]) > 1 else ""
        print(f"    addr={lg['address']} t0={t0[:20]} t1={t1[:42]} data={lg['data'][:150]}")

print("\n=== BOOK (whale) ===")
for attempt in range(4):
    d = jget(f"https://core.avantisfi.com/user-data?trader={WHALE}")
    if isinstance(d, dict):
        pos = d.get("positions", [])
        lo = d.get("limitOrders", [])
        print(f"attempt{attempt} positions={len(pos)} limitOrders={len(lo)}")
        for p in pos:
            print("   POS", json.dumps(p)[:500])
        if pos:
            break
    else:
        print(f"attempt{attempt} failed -> {str(d)[:120]}")

print("\n=== TRADE HISTORY (authoritative structs) ===")
for url in [
    f"https://api.avantisfi.com/v2/history/portfolio/profit-loss/{WHALE}/grouped/2026-11-02",
    f"https://api.avantisfi.com/v2/history/portfolio/top/{WHALE}/8/1793600000",
]:
    d = jget(url)
    print("==", url)
    print(json.dumps(d)[:2500])

print("\n=== USDC legs (whale) from blk", FROM, "===")
topic = "0x000000000000000000000000" + WHALE[2:].lower()
for direction, topics in (("OUT", [XFER, topic, None]), ("IN", [XFER, None, topic])):
    d = rpc("eth_getLogs", [{"address": USDC, "fromBlock": hex(FROM), "toBlock": hex(tip), "topics": topics}])
    rl = d.get("result", []) if d else []
    print(f"USDC {direction}: {len(rl)}")
    for e2 in rl:
        amt = int(e2["data"], 16) / 1e6
        other = "0x" + (e2["topics"][2][-40:] if direction == "OUT" else e2["topics"][1][-40:])
        print(f"   blk {hx(e2['blockNumber'])} {ts(hx(e2['blockNumber']))} amt={amt:,.2f} other={other} tx={e2['transactionHash'][:22]}")

print("\n=== MOI status ===")
for e in wl:
    st = jget(f"https://api.avantisfi.com/v2/market-order-initiated/status/{e['transactionHash']}")
    print(f"  {e['transactionHash'][:22]} -> {json.dumps(st)[:250]}")
print("DONE")
