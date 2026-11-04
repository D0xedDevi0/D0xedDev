import json,subprocess,datetime
RPC="https://base-rpc.publicnode.com"
def curl(url,payload=None,timeout=40):
    a=["curl","-s","--max-time",str(timeout),"-A","Mozilla/5.0"]
    if payload is not None:
        a+=["-H","Content-Type: application/json","-X","POST","--data-binary",json.dumps(payload)]
    a.append(url)
    p=subprocess.run(a,capture_output=True,text=True)
    try: return json.loads(p.stdout)
    except: return None
def rpc(m,p):
    return curl(RPC,{"jsonrpc":"2.0","id":1,"method":m,"params":p})
# pair map
d=curl("https://tx-builder.avantisfi.com/pairs")
print("pairs type",type(d))
if isinstance(d,dict):
    ps=d.get("pairs") or d.get("data") or d
    if isinstance(ps,list):
        for p in ps:
            if p.get("pairIndex") in (154,79,115,116,21,43):
                print("PAIR",p.get("pairIndex"),p.get("from"),p.get("to"),"maxLev",p.get("maxLeverage") or p.get("maxLev"))
for w in ["0xda5f96474050184b9b5b466310a88460b0139982","0x4b5560f4edf8d2b1a9265f6e6e655278aeab0691","0x055a36e1b88b05c6c20abeb222a0cdc823cfadc4"]:
    c=rpc("eth_getCode",[w,"latest"])
    code=c.get("result") if c else None
    print("\nWALLET",w,"codebytes",(len(code)-2)//2 if code else "ERR")
    h=curl(f"https://api.avantisfi.com/v2/history/portfolio/top/{w}/25/1793400000")
    pf=(h or {}).get("portfolio") or []
    print(" history rows",len(pf))
    for row in pf[-8:]:
        ev=row.get("event") or {}; a=(ev.get("args") or {}).get("t") or {}
        print("  ",row.get("timeStamp"),"pair",a.get("pairIndex"),"buy",a.get("buy"),"lev",a.get("leverage"),"coll",a.get("initialPosToken"),"gross",row.get("_grossPnl"),"net",row.get("_mapped_netPnl"))
