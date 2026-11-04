#!/usr/bin/env python3
"""run#154 whale history: full tx, MOI status, portfolio history/PnL for 0xa0EFAf3b."""
import json, subprocess, datetime

RPC = "https://base-rpc.publicnode.com"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"

def curl(url, payload=None, timeout=40):
    a = ["curl", "-s", "--max-time", str(timeout), "-A", "Mozilla/5.0"]
    if payload is not None:
        a += ["-H", "Content-Type: application/json", "-X", "POST", "--data-binary", json.dumps(payload)]
    a.append(url)
    p = subprocess.run(a, capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return p.stdout

# 1) full MOI log for whale in the window
d = curl(RPC, {"jsonrpc":"2.0","id":1,"method":"eth_getLogs","params":[{
    "address":"0x44914408af82bC9983bbb330e3578E1105e11d4e",
    "fromBlock":hex(53415130),"toBlock":hex(53415134),
    "topics":[MOI, "0x000000000000000000000000"+WHALE[2:].lower()]}]})
print("MOI logs:", json.dumps(d)[:900])
txh = None
if isinstance(d, dict) and d.get("result"):
    txh = d["result"][0]["transactionHash"]
print("TX", txh)

# 2) settlement status
if txh:
    s = curl(f"https://api.avantisfi.com/v2/market-order-initiated/status/{txh}")
    print("STATUS:", json.dumps(s)[:1400])

for name, url in [
    ("HISTORY", f"https://api.avantisfi.com/v2/history/portfolio/history/{WHALE}/1/20"),
    ("ALL", f"https://api.avantisfi.com/v2/history/portfolio/all/{WHALE}/1/20"),
    ("TOP", f"https://api.avantisfi.com/v2/history/portfolio/top/{WHALE}"),
    ("PL", f"https://api.avantisfi.com/v2/history/portfolio/profit-loss/{WHALE}"),
    ("PLg", f"https://api.avantisfi.com/v2/history/portfolio/profit-loss/{WHALE}/grouped"),
]:
    r = curl(url)
    print(f"== {name}:", json.dumps(r)[:1500])
