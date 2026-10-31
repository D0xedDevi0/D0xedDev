import json, subprocess, collections
RPC="https://base-rpc.publicnode.com"
ROUTER="0x44914408af82bC9983bbb330e3578E1105e11d4e"
MOI="0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
def curl(url,p,timeout=45):
    r=subprocess.run(["curl","-s","--max-time",str(timeout),"-H","Content-Type: application/json","-A","Mozilla/5.0","-X","POST","--data-binary",json.dumps(p),url],capture_output=True,text=True)
    try: return json.loads(r.stdout)
    except Exception: return None
def rpc(m,p,tries=4):
    for _ in range(tries):
        d=curl(RPC,{"jsonrpc":"2.0","id":1,"method":m,"params":p})
        if d and ("result" in d or "error" in d): return d
    return None
def logs(addr,frm,to,topics=None):
    out=[];f=frm
    while f<=to:
        t=min(f+998,to); pr={"address":addr,"fromBlock":hex(f),"toBlock":hex(t)}
        if topics: pr["topics"]=topics
        d=rpc("eth_getLogs",[pr])
        if d and d.get("result"): out.extend(d["result"])
        f=t+1
    return out
cache={}
def codeclass(a):
    if a in cache: return cache[a]
    d=rpc("eth_getCode",[a,"latest"]); code=(d.get("result") or "") if d else ""
    r="7702->0x"+code[8:48] if code.startswith("0xef0100") else ("PURE_EOA" if code=="0x" else "contract len=%d"%((len(code)-2)//2))
    cache[a]=r; return r
for tip,tag in [(53279029,"run#118tip 08:0x"),(53282835,"run#119tip 10:0x"),(53286406,"run#120tip 12:0x")]:
    ev=logs(ROUTER,tip-7200,tip,[MOI])
    bytr=collections.Counter()
    for e in ev:
        t1=(e.get("topics") or [None,None])[1]
        if t1: bytr["0x"+t1[-40:]]+=1
    cls=collections.Counter(); pos=0
    for tr,n in bytr.items():
        c=codeclass(tr); cls[c]+=n
        if c.startswith("7702->"): pos+=n
    tot=sum(bytr.values())
    print(f"{tag} MOI4h={tot} traders={len(bytr)} 7702={pos} ({round(pos/tot*100,1) if tot else 0}%)")
    for c,n in cls.most_common(6): print(f"     {c}  {n}  ({round(n/tot*100,1)}%)")
