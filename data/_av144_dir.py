import json,subprocess,datetime
RPC="https://base-rpc.publicnode.com"
ROUTER="0x44914408af82bC9983bbb330e3578E1105e11d4e"
W="0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
MOI="0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
def rpc(m,p,tries=4):
    for _ in range(tries):
        r=subprocess.run(["curl","-s","--max-time","40","-H","Content-Type: application/json","-A","Mozilla/5.0","-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}),RPC],capture_output=True,text=True)
        try:
            d=json.loads(r.stdout)
            if "result" in d or "error" in d: return d
        except Exception: pass
    return None
def scan(f,t):
    d=rpc("eth_getLogs",[{"address":ROUTER,"fromBlock":hex(f),"toBlock":hex(t),"topics":[MOI,"0x000000000000000000000000"+W[2:].lower()]}])
    return d.get("result") if d and d.get("result") is not None else []
for f,t,label in [(52861600,52862500,"OCT20 pair1 BTC 17x (lane says SHORT)"),
                  (52913400,52914000,"OCT21 gold open (lane says LONG)"),
                  (53262000,53263000,"OCT30 gold session6 (lane says LONG)"),
                  (53235000,53235600,"OCT29 gold leg (lane says LONG)")]:
    evs=scan(f,t)
    print("==",label,"events:",len(evs))
    for e in evs:
        bn=int(e["blockNumber"],16); data=e["data"][2:]; w=[data[i:i+64] for i in range(0,len(data),64)]
        bt=rpc("eth_getBlockByNumber",[hex(bn),False])
        ts=datetime.datetime.fromtimestamp(int(bt["result"]["timestamp"],16),datetime.UTC).strftime("%m-%d %H:%M:%SZ")
        print(f"   blk {bn} {ts} pair={int(w[0],16)} w1={int(w[1],16)} w2={int(w[2],16)} coll={int(w[6],16)/1e6:,.2f} lev={int(w[7],16)/1e10:g} w11={int(w[11],16)/1e10:,.4f}")
