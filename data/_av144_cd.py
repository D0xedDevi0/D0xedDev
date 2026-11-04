import json,subprocess
RPC="https://base-rpc.publicnode.com"
TX="0x24c648262d860bba9ed6722fe7309c7b26c7c1555a6a796fe46bb0d1f8bc3fce"
def rpc(m,p):
    r=subprocess.run(["curl","-s","--max-time","40","-H","Content-Type: application/json","-A","Mozilla/5.0","-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}),RPC],capture_output=True,text=True)
    return json.loads(r.stdout)
d=rpc("eth_getTransactionByHash",[TX])["result"]
inp=d["input"][2:]
for i in range(0,len(inp),64):
    print(i//64, inp[i:i+64])
