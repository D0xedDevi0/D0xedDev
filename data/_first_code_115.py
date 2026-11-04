#!/usr/bin/env python3
"""Find first block where code appears at given addresses (binary search on eth_getCode)."""
import json, subprocess, datetime, sys

RPC = "https://base-rpc.publicnode.com"


def rpc(method, params):
    p = subprocess.run(["curl", "-s", "--max-time", "25", "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary",
                        json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}), RPC],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout).get("result")
    except Exception:
        return None


def ts(bn):
    r = rpc("eth_getBlockByNumber", [hex(bn), False])
    if not r:
        return "?"
    return datetime.datetime.fromtimestamp(int(r["timestamp"], 16), datetime.UTC).strftime("%Y-%m-%d %H:%M UTC")


tip = int(rpc("eth_blockNumber", []), 16)
print("tip", tip, ts(tip))
for addr in sys.argv[1:]:
    lo, hi = 1, tip
    if rpc("eth_getCode", [addr, hex(hi)]) in (None, "0x"):
        print(addr, "NO CODE at tip")
        continue
    while lo < hi:
        mid = (lo + hi) // 2
        c = rpc("eth_getCode", [addr, hex(mid)])
        if c in (None, "0x"):
            lo = mid + 1
        else:
            hi = mid
    print(addr, "first code block:", lo, ts(lo), "age_hrs", round((tip - lo) * 2 / 3600, 2))
