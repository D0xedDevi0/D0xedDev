#!/usr/bin/env python3
"""Characterize the run#134 ~16-17Z burst: every MOI open > 800 collateral in last 3h."""
import json, subprocess, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"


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


tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
for blk in range(tip, tip - 5400, -1800):
    d = rpc("eth_getBlockByNumber", [hex(blk), False])
    ts = hx(d["result"]["timestamp"]) if d and d.get("result") else 0
    print(blk, datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime("%H:%M:%SZ"))

rows, e3 = chunked(ROUTER, tip - 5400, tip, [MOI])
big = []
for e in rows:
    data = e.get("data", "0x")[2:]
    w = [data[i:i + 64] for i in range(0, len(data), 64)]
    if len(w) < 12:
        continue
    coll = int(w[6], 16) / 1e6
    if coll < 800:
        continue
    lev = int(w[7], 16) / 1e10
    t1 = (e.get("topics") or [None, None])[1]
    trader = "0x" + t1[-40:] if t1 else "?"
    bn = hx(e["blockNumber"])
    big.append((bn, coll, trader, int(w[0], 16), int(w[1], 16), lev, e["transactionHash"]))
big.sort()
cache = {}
for bn, coll, trader, pair, buy, lev, tx in big:
    if bn not in cache:
        d = rpc("eth_getBlockByNumber", [hex(bn), False])
        ts = hx(d["result"]["timestamp"]) if d and d.get("result") else 0
        cache[bn] = datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime("%H:%M:%SZ")
    print(f"{bn} {cache[bn]} | {coll:>12,.2f} | pair {pair:>3} | {'LONG ' if buy else 'SHORT'} | lev {lev:g} | {trader} | {tx[:26]}")
print("count>800:", len(big), "chunk_errors", e3)
