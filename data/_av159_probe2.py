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
def rpc(m,p): return curl(RPC,{"jsonrpc":"2.0","id":1,"method":m,"params":p})
for u in ["https://tx-builder.avantisfi.com/pairs","https://data.avantisfi.com/v2/trading"]:
    d=curl(u)
    print("==",u,"->",type(d))
    if isinstance(d,dict):
        print(" keys:",list(d.keys())[:8])
        s=json.dumps(d)
        print(" sample:",s[:600])
    print()
