import json,subprocess,datetime
RPC="https://base-rpc.publicnode.com"
TX="0x24c648262d860bba9ed6722fe7309c7b26c7c1555a6a796fe46bb0d1f8bc3fce"
def rpc(m,p,tries=4):
    for _ in range(tries):
        r=subprocess.run(["curl","-s","--max-time","40","-H","Content-Type: application/json","-A","Mozilla/5.0","-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}),RPC],capture_output=True,text=True)
        try:
            d=json.loads(r.stdout)
            if "result" in d or "error" in d: return d
        except Exception: pass
    return None
d=rpc("eth_getTransactionByHash",[TX])["result"]
print("from",d["from"]); print("to",d["to"]); print("inputlen",len(d["input"]))
inp=d["input"][2:]
print("selector",inp[:8])
ws=[inp[i:i+64] for i in range(0,len(inp),64)]
for i,w in enumerate(ws):
    print(i, w[:16], int(w,16) if len(w)==64 else "")
rc=rpc("eth_getTransactionReceipt",[TX])["result"]
print("status",rc["status"],"block",int(rc["blockNumber"],16))
print("logs:")
for l in rc["logs"]:
    print("  ",l["address"], l["topics"][0][:20], len(l["topics"]))
