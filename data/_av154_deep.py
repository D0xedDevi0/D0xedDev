#!/usr/bin/env python3
"""run#154 whale deep: USDC inflow, top/20, all-limit, recent closes."""
import json, subprocess, datetime

RPC = "https://base-rpc.publicnode.com"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
PREV = 53412146

def rpc(method, params, tries=4):
    for _ in range(tries):
        p = subprocess.run(["curl","-s","--max-time","45","-A","Mozilla/5.0","-H","Content-Type: application/json",
                            "-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":method,"params":params}), RPC],
                           capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
            if "result" in d or "error" in d: return d
        except Exception: pass
    return None

def curl(url):
    p = subprocess.run(["curl","-s","--max-time","40","-A","Mozilla/5.0",url], capture_output=True, text=True)
    try: return json.loads(p.stdout)
    except Exception: return p.stdout

tip = int(rpc("eth_blockNumber",[])["result"],16)
print("TIP", tip)
# USDC in + out to whale
for label, topics in [("IN",[XFER,None,"0x000000000000000000000000"+WHALE[2:].lower()]),
                      ("OUT",[XFER,"0x000000000000000000000000"+WHALE[2:].lower()])]:
    d = rpc("eth_getLogs",[{"address":USDC,"fromBlock":hex(PREV),"toBlock":hex(tip),"topics":topics}])
    logs = d.get("result",[]) if d else []
    print(f"USDC {label}: {len(logs)}")
    for e in logs:
        amt = int(e["data"][2:],16)/1e6 if e.get("data") and len(e["data"])>2 else 0
        frm = "0x"+e["topics"][1][-40:]
        to = "0x"+e["topics"][2][-40:]
        bn = int(e["blockNumber"],16)
        print(f"   blk {bn} amt {amt:,.2f} from {frm} to {to} tx {e['transactionHash']}")

for name,url in [
    ("TOP20", f"https://api.avantisfi.com/v2/history/portfolio/top/{WHALE}/20"),
    ("ALL50", f"https://api.avantisfi.com/v2/history/portfolio/all/{WHALE}/1/50"),
    ("HIST5", f"https://api.avantisfi.com/v2/history/portfolio/history/{WHALE}/1/5"),
]:
    r = curl(url)
    if isinstance(r, dict) and r.get("portfolio") is not None:
        pf = r["portfolio"]
        print(f"== {name}: n={len(pf)} count={r.get('count')}")
        for it in pf[:8]:
            ts = it.get("timeStamp") or it.get("longTimestamp")
            args = (it.get("event") or {}).get("args", {})
            g = it.get("_grossPnl", it.get("grossPnl"))
            print("   ", ts, "gross", g, "buytrader", (args.get("t") or {}).get("pairIndex"))
    else:
        print(f"== {name}: {json.dumps(r)[:300]}")
