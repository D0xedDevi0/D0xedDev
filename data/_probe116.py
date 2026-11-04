import json,subprocess,collections,datetime
RPC="https://base-rpc.publicnode.com"; ROUTER="0x44914408af82bC9983bbb330e3578E1105e11d4e"
MOI="0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
def rpc(m,p,tries=4):
    for _ in range(tries):
        r=subprocess.run(["curl","-s","--max-time","45","-H","Content-Type: application/json","-X","POST",
            "--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}),RPC],capture_output=True,text=True)
        try:
            d=json.loads(r.stdout)
            if "result" in d or "error" in d: return d
        except Exception: pass
    return None
def chunked(addr,frm,to,topics=None):
    out=[];f=frm
    while f<=to:
        t=min(f+998,to);params={"address":addr,"fromBlock":hex(f),"toBlock":hex(t)}
        if topics:params["topics"]=topics
        d=rpc("eth_getLogs",[params])
        if d and d.get("result") is not None: out.extend(d["result"])
        f=t+1
    return out
tip=int(rpc("eth_blockNumber",[])["result"],16)
print("TIP",tip)
W="0x63fa0a1dcbcc27c99a224131f3509b141e82b526"
w0=tip-7200
logs=chunked(ROUTER,w0,tip)
print("ROUTER 4h logs",len(logs))
cnt=collections.Counter()
mine=[]
for e in logs:
    tp=e.get("topics") or []
    t1=tp[1] if len(tp)>1 else None
    if t1 and t1.lower().endswith(W[2:].lower()):
        mine.append(e); cnt[(tp[0][:18] if tp else "notopics")]+=1
print("EVENTS for",W[:10],"4h =",len(mine))
for k,v in cnt.most_common(): print("   topic0",k,v)
moi=[e for e in mine if (e.get("topics") or [""])[0].lower()==MOI.lower()]
print("MOI(opens) for wallet =",len(moi))
import statistics
cols=[]
for e in moi:
    d=e.get("data","0x")[2:]; w=[d[i:i+64] for i in range(0,len(d),64)]
    if len(w)<12: continue
    cols.append((int(w[6],16)/1e6,int(w[7],16)/1e10,int(w[0],16),int(w[1],16)))
print("coll samples:",[round(c) for c,_,_,_ in cols[:20]])
print("coll sum",round(sum(c for c,_,_,_ in cols),2),"n",len(cols))
print("pairs",sorted(set(p for _,_,p,_ in cols))[:20],"levs",sorted(set(round(l,1) for _,l,_,_ in cols))[:20])
# also total MOI 4h and top traders
allm=[e for e in logs if (e.get("topics") or [""])[0].lower()==MOI.lower()]
print("TOTAL MOI 4h",len(allm))
# other classes
for cc in [W,"0x7032223c02a92d36c6da93c3d4fef41c38f7494c","0xd4865e4dbf70206f128658a1ec000826cec79af4"]:
    d=rpc("eth_getCode",[cc,"latest"]); code=d.get("result","")
    print("CODE",cc[:10],code[:50] if code.startswith("0xef0100") else ("len%d"%((len(code)-2)//2)))
