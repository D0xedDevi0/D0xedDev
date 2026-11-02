import json,subprocess,datetime
RPC="https://base-rpc.publicnode.com"
ROUTER="0x44914408af82bC9983bbb330e3578E1105e11d4e"
W="0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
MOI="0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
def rpc(m,p):
    for _ in range(3):
        r=subprocess.run(["curl","-s","--max-time","45","-H","Content-Type: application/json","-A","Mozilla/5.0","-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}),RPC],capture_output=True,text=True)
        try:
            d=json.loads(r.stdout)
            if "result" in d or "error" in d: return d
        except: pass
    return {}
def scan(f,t):
    d=rpc("eth_getLogs",[{"address":ROUTER,"fromBlock":hex(f),"toBlock":hex(t),"topics":[MOI,"0x000000000000000000000000"+W[2:].lower()]}])
    return d.get("result") if d and d.get("result") is not None else []
tip=53380011
evs=[]
f=tip-21600-36000
while f<=tip-21600:
    t=min(f+8999,tip-21600)
    evs+=scan(f,t); f=t+1
print("whale MOI events in [tip-57600, tip-21600]:",len(evs))
for e in evs:
    bn=int(e["blockNumber"],16)
    bt=rpc("eth_getBlockByNumber",[hex(bn),False])
    ts=datetime.datetime.fromtimestamp(int(bt["result"]["timestamp"],16),datetime.UTC).strftime("%Y-%m-%d %H:%M:%SZ")
    data=e["data"][2:]; w=[data[i:i+64] for i in range(0,len(data),64)]
    print("   blk",bn,ts,"pair",int(w[0],16),"coll",f"{int(w[6],16)/1e6:,.2f}","lev",int(w[7],16)/1e10,"w1",int(w[1],16))
