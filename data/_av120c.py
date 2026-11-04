import json,subprocess,collections
RPC="https://base-rpc.publicnode.com"
ROUTER="0x44914408af82bC9983bbb330e3578E1105e11d4e"
W="0x6794c4220791d85f640274b9391d4c70cd92c1b4"
D="0x612373d7003d694220f7800eeaf8e3924c0951d3"
def curl(u,p):
    r=subprocess.run(["curl","-s","--max-time","45","-H","Content-Type: application/json","-A","Mozilla/5.0","-X","POST","--data-binary",json.dumps(p),u],capture_output=True,text=True)
    try: return json.loads(r.stdout)
    except Exception: return None
def rpc(m,p):
    for _ in range(3):
        d=curl(RPC,{"jsonrpc":"2.0","id":1,"method":m,"params":p})
        if d and "result" in d: return d["result"]
    return None
tip=int(rpc("eth_blockNumber",[]),16)
frm=tip-50000  # ~28h
ev=[]
f=frm
while f<=tip:
    t=min(f+998,tip)
    r=rpc("eth_getLogs",[{"address":ROUTER,"fromBlock":hex(f),"toBlock":hex(t),"topics":[None,"0x000000000000000000000000"+W[2:]]}])
    if r: ev.extend(r)
    f=t+1
print("wallet router events last", tip-frm,"blocks:",len(ev))
bns=sorted(int(e["blockNumber"],16) for e in ev)
if bns:
    print("first blk",bns[0],"last blk",bns[-1],"tip",tip)
    # hourly histogram
    h=collections.Counter((tip-b)//1800 for b in bns)
    print("count per 30min-bucket back from tip:",dict(sorted(h.items())))
# delegation set block for W
print("code", (rpc("eth_getCode",[W,"latest"]) or "")[:60])
