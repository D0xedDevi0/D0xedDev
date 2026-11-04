#!/usr/bin/env python3
"""run#157 verify: whale 0xa0EFAf3b — the 106-min XAU hold, the mid-hold margin pull
(collateral 717,867 -> 417,624 at unchanged notional), the 17:50:31 close, the 17:51:39 re-arm.
On-chain: router logs touching the whale + USDC legs + receipt decode."""
import json, subprocess, datetime, collections

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
STORAGE = "0x8a311D7048c35985aa31C131B9A13e03a5f7422d"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
WT = WHALE[2:].lower()
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
FROM = 53421200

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

def jget(u, tries=3):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "30", "-A", "Mozilla/5.0", u], capture_output=True, text=True)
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
        TS[bn] = datetime.datetime.fromtimestamp(hx(d["result"]["timestamp"]), datetime.UTC).strftime("%H:%M:%SZ") if (d and d.get("result")) else "?"
    return TS[bn]

print("=== run#157 verify", datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M UTC"), "===")
tip = hx(rpc("eth_blockNumber", [])["result"])
print("TIP", tip, ts(tip))

# ---- all router logs touching the whale
logs = []
f = FROM
while f <= tip:
    t = min(f + 9000, tip)
    d = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t), "topics": [None, None, None]}])
    if d and d.get("result"):
        logs.extend([e for e in d["result"] if any(WT in (tp or "").lower() for tp in e.get("topics", []))])
    f = t + 1
print("whale router logs in window:", len(logs))
for e in logs:
    bn = hx(e["blockNumber"])
    data = e["data"][2:]
    words = [int(data[i:i+64], 16) for i in range(0, len(data), 64)]
    print(f"  blk {bn} {ts(bn)} t0={e['topics'][0][:18]} ntopics={len(e['topics'])} tx={e['transactionHash']}")
    if e["topics"][0] == MOI:
        for i, w in enumerate(words):
            print(f"     w[{i}] {w} /1e6={w/1e6:,.2f} /1e10={w/1e10:g}")

# ---- receipts
print("\n=== RECEIPTS (whale txs) ===")
seen = set()
for e in logs:
    txh = e["transactionHash"]
    if txh in seen:
        continue
    seen.add(txh)
    r = rpc("eth_getTransactionReceipt", [txh])
    res = (r or {}).get("result")
    if not res:
        print("receipt fail", txh); continue
    bn = hx(res["blockNumber"])
    print(f"\nTX {txh} status={res['status']} blk {bn} {ts(bn)} from={res['from']}")
    for lg in res.get("logs", []):
        t = lg["topics"]
        lp = json.dumps({"addr": lg["address"], "t0": t[0][:18] if t else None,
                         "n": len(t), "data": lg["data"][:100]})
        print("   ", lp)

# ---- USDC legs
print("\n=== USDC legs (whale) ===")
tap = "0x000000000000000000000000" + WT
for direction, topics in (("OUT", [XFER, tap, None]), ("IN", [XFER, None, tap])):
    d = rpc("eth_getLogs", [{"address": USDC, "fromBlock": hex(FROM), "toBlock": hex(tip), "topics": topics}])
    rl = (d or {}).get("result") or []
    print(f"USDC {direction}: {len(rl)}")
    for e2 in rl:
        amt = int(e2["data"], 16) / 1e6
        other = "0x" + (e2["topics"][2][-40:] if direction == "OUT" else e2["topics"][1][-40:])
        bn = hx(e2["blockNumber"])
        print(f"   blk {bn} {ts(bn)} amt={amt:,.2f} other={other} tx={e2['transactionHash'][:24]}")

# ---- book 3 reads
print("\n=== BOOK (3 reads) ===")
for i in range(3):
    b = jget(f"https://core.avantisfi.com/user-data?trader={WHALE}")
    if isinstance(b, dict):
        pos = b.get("positions") or []
        print(f"read{i}: positions={len(pos)}")
        for p in pos:
            print("   ", json.dumps({k: p.get(k) for k in ("pairIndex", "index", "buy", "collateral", "leverage", "openPrice", "sl", "tp", "openedAt")}))
            print("    openedAt:", datetime.datetime.fromtimestamp(int(p["openedAt"]), datetime.UTC).strftime("%H:%M:%SZ"))
    else:
        print(f"read{i}: FAILED", str(b)[:100])
    if i < 2:
        subprocess.run(["sleep", "30"])

# ---- grouped PL + pair 21 config
print("\n=== grouped PL today ===")
print(json.dumps(jget(f"https://api.avantisfi.com/v2/history/portfolio/profit-loss/{WHALE}/grouped/2026-11-02"))[:500])
print("\n=== pair 21 (XAU) config ===")
d2 = jget("https://data.avantisfi.com/v2/trading")
if isinstance(d2, dict):
    pi = d2.get("pairInfos") or {}
    v = pi.get("21") if isinstance(pi, dict) else None
    if v:
        print(json.dumps(v)[:700])
print("DONE")
