#!/usr/bin/env python3
"""run#108b: decode the 7702 gold desk (whale 0xa0EFAf3b) session legs."""
import json, subprocess, collections

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
PADW = "0x000000000000000000000000" + WHALE[2:].lower()
LOOKBACK = 8000


def rpc(method, params, tries=4):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "45", "-H", "Content-Type: application/json",
                            "-A", "Mozilla/5.0", "-X", "POST", "--data-binary",
                            json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}), RPC],
                           capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
        except Exception:
            continue
        if "result" in d or "error" in d:
            return d
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def chunked(addr, frm, to, topics=None):
    out, errs = [], 0
    f = frm
    while f <= to:
        t = min(f + 998, to)
        pr = {"address": addr, "fromBlock": hex(f), "toBlock": hex(t)}
        if topics:
            pr["topics"] = topics
        d = rpc("eth_getLogs", [pr])
        if not d or d.get("result") is None:
            errs += 1
        else:
            out.extend(d["result"])
        f = t + 1
    return out, errs


tip = hx((rpc("eth_blockNumber", [])).get("result"))
frm = tip - LOOKBACK
print("TIP", tip, "from", frm)

# whale router events (topic1 = trader)
wev, e = chunked(ROUTER, frm, tip, [None, PADW])
print("WHALE_ROUTER_EVENTS", len(wev), "errs", e)
sigs = collections.Counter(x["topics"][0] for x in wev)
print("SIGS:", json.dumps({k[:12]: v for k, v in sigs.most_common(20)}))

# all MOI on the router in window, decode, keep whale + big
moi, _ = chunked(ROUTER, frm, tip, [MOI])
print("MOI_ALL_8000blk", len(moi))


def dec(e):
    data = e.get("data", "0x")[2:]
    w = [data[i:i+64] for i in range(0, len(data), 64)]
    if len(w) < 12:
        return None
    return dict(blk=hx(e["blockNumber"]), pair=int(w[0], 16), buy=int(w[1], 16),
                coll=int(w[6], 16) / 1e6, lev=int(w[7], 16) / 1e10,
                entry=int(w[11], 16) / 1e10, tx=e["transactionHash"],
                trader="0x" + ((e.get("topics") or [None, None] * 2)[1] or "0x0")[-40:])


opens = [d for d in (dec(x) for x in moi) if d]
wh = [o for o in opens if o["trader"].lower() == WHALE.lower()]
print("WHALE_MOI_8000blk", len(wh))
for o in sorted(wh, key=lambda x: x["blk"]):
    print(f"   open blk {o['blk']} | {o['coll']:>12,.2f} | pair {o['pair']} | {'LONG' if o['buy'] else 'SHORT'} "
          f"| lev {o['lev']:g} | entry {o['entry']:g} | {o['tx'][:24]}")

# block timestamps for the whale's event blocks
blks = sorted({o["blk"] for o in wh} | {hx(x["blockNumber"]) for x in wev})
import datetime
for b in blks:
    d = rpc("eth_getBlockByNumber", [hex(b), False])
    ts = hx(d["result"]["timestamp"]) if d and d.get("result") else None
    print("   BLK", b, datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime("%Y-%m-%d %H:%M:%SZ") if ts else "?")

# USDC ledger both directions
outs, _ = chunked(USDC, frm, tip, [XFER, PADW])
ins, _ = chunked(USDC, frm, tip, [XFER, None, PADW])
print("USDC out", len(outs), "in", len(ins))
rows = []
for x in outs:
    rows.append((hx(x["blockNumber"]), "OUT", "0x" + x["topics"][2][-40:], int(x["data"], 16) / 1e6, x["transactionHash"]))
for x in ins:
    rows.append((hx(x["blockNumber"]), "IN ", "0x" + x["topics"][1][-40:], int(x["data"], 16) / 1e6, x["transactionHash"]))
rows.sort()
net = 0.0
for b, d, cp, amt, tx in rows:
    net += amt if d == "IN " else -amt
    print(f"   blk {b} {d} {amt:>14,.2f} USDC cp {cp} tx {tx[:22]}")
print("NET_USDC_FLOW %.2f" % net)
