import json, subprocess, datetime, collections
RPC="https://base-rpc.publicnode.com"; ROUTER="0x44914408af82bC9983bbb330e3578E1105e11d4e"
MOI="0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
def rpc(m,p,tries=4):
    for _ in range(tries):
        r=subprocess.run(["curl","-s","--max-time","45","-H","Content-Type: application/json","-A","Mozilla/5.0","-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}),RPC],capture_output=True,text=True)
        try:
            d=json.loads(r.stdout)
            if "result" in d or "error" in d: return d
        except: pass
    return None
def chunked(addr,frm,to,topics=None):
    out,errs=[],0; f=frm
    while f<=to:
        t=min(f+998,to)
        pa={"address":addr,"fromBlock":hex(f),"toBlock":hex(t)}
        if topics: pa["topics"]=topics
        d=rpc("eth_getLogs",[pa])
        if d is None or "error" in d or d.get("result") is None: errs+=1
        else: out.extend(d["result"])
        f=t+1
    return out,errs
def codeclass(a):
    cd=rpc("eth_getCode",[a,"latest"]); code=(cd.get("result") or "") if cd else ""
    if code.startswith("0xef0100"): return "7702"
    if code=="0x": return "EOA"
    return "contract"
tip=int(rpc("eth_blockNumber",[])["result"],16)
print("TIP",tip)
for win in (1800,3600,7200,14400):
    ev,_=chunked(ROUTER,tip-win,tip,[MOI])
    trs=collections.Counter()
    for e in ev:
        t1=(e.get("topics") or [None,None])[1]
        trs["0x"+t1[-40:] if t1 else "?"]+=1
    tot=len(ev)
    c={}
    for tr,n in trs.items():
        c[tr]=codeclass(tr)
    n77=sum(n for tr,n in trs.items() if c[tr]=="7702")
    # dust-filtered: drop wallets whose events are all <= 1.5 USDC collateral
    big={}
    for e in ev:
        t1=(e.get("topics") or [None,None])[1]; tr="0x"+t1[-40:] if t1 else "?"
        d=e.get("data","0x")[2:]; w=[d[i:i+64] for i in range(0,len(d),64)]
        if len(w)<8: continue
        coll=int(w[6],16)/1e6
        big[tr]=max(big.get(tr,0),coll)
    realtr={tr for tr,mx in big.items() if mx>5.0}
    tot_real=sum(n for tr,n in trs.items() if tr in realtr)
    n77_real=sum(n for tr,n in trs.items() if tr in realtr and c[tr]=="7702")
    print(f"win={win//300}h tot={tot} 7702={n77} ({round(n77/tot*100,1) if tot else 0}%) | real(>5usdc traders) tot={tot_real} 7702={n77_real} ({round(n77_real/tot_real*100,1) if tot_real else 0}%) | wallets={len(trs)} realw={len(realtr)}")
