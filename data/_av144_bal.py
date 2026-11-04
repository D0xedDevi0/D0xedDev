import json,subprocess,datetime
RPC="https://base-rpc.publicnode.com"
W="0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
XFER="0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
def rpc(m,p):
    r=subprocess.run(["curl","-s","--max-time","45","-H","Content-Type: application/json","-A","Mozilla/5.0","-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}),RPC],capture_output=True,text=True)
    try: return json.loads(r.stdout)
    except: return {}
tip=53375338
outs=ins=[]
for tag,topics in (("OUT",[XFER,"0x000000000000000000000000"+W[2:].lower()]),("IN",[XFER,None,"0x000000000000000000000000"+W[2:].lower()])):
    f=tip-7200; res=[]
    while f<=tip:
        t=min(f+3600-1,tip)
        d=rpc("eth_getLogs",[{"address":USDC,"fromBlock":hex(f),"toBlock":hex(t),"topics":topics}])
        if d and d.get("result") is not None: res.extend(d["result"])
        f=t+1
    print(tag,len(res))
    for e in res:
        bn=int(e["blockNumber"],16); amt=int(e["data"],16)/1e6
        print("   blk",bn,"amt",f"{amt:,.2f}","other",e["topics"][2][-40:][:12])
