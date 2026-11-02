#!/usr/bin/env python3
"""run#154 close-event hunt: all router logs around blk 53415130-53415145 + receipt events."""
import json, subprocess

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"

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

d = rpc("eth_getLogs",[{"address":ROUTER,"fromBlock":hex(53415128),"toBlock":hex(53415145)}])
logs = d.get("result",[]) if d else []
print("router logs in range:", len(logs))
for e in logs:
    t0 = e["topics"][0][:20]
    t1 = ("0x"+e["topics"][1][-40:]) if len(e["topics"])>1 else None
    mark = " <== WHALE" if t1 and t1.lower()==WHALE.lower() else ""
    print(f"  blk {int(e['blockNumber'],16)} t0={t0} t1={t1} tx={e['transactionHash'][:20]}{mark}")

for txh in ["0x5c099e0e47eba48019029520a2bf4cb83ff24f4e73e04548b6408375b21dd11c",
            "0x356ef6a803e7885d9fb058a24485d4cc3d6b97092c1a70c297f5924cc0397f98"]:
    r = rpc("eth_getTransactionReceipt",[txh])
    res = r.get("result") if r else None
    if not res:
        print("receipt fail", txh); continue
    print(f"=== TX {txh[:20]} status={res.get('status')} from={res.get('from')} to={res.get('to')} blk={int(res['blockNumber'],16)}")
    for lg in res.get("logs",[]):
        t0 = lg["topics"][0][:20]
        t1 = ("0x"+lg["topics"][1][-40:]) if len(lg["topics"])>1 else ""
        print(f"    log addr={lg['address'][:12]} t0={t0} t1={t1} data={lg['data'][:130]}")

# close price: get BTC pair 116 latest price from data api
for url in ["https://data.avantisfi.com/v2/trading",
            "https://tx-builder.avantisfi.com/pairs"]:
    p = subprocess.run(["curl","-s","--max-time","30","-A","Mozilla/5.0",url],capture_output=True,text=True)
    print(f"== {url}: {p.stdout[:600]}")
