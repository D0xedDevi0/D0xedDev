import json,subprocess
RPC="https://base-rpc.publicnode.com"
def rpc(m,p):
    r=subprocess.run(["curl","-s","--max-time","30","-H","Content-Type: application/json","-A","Mozilla/5.0","-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}),RPC],capture_output=True,text=True)
    try: return json.loads(r.stdout)
    except: return None
for a in ["0x74b2cb121fc5b057dd66b582dfc263153263104b","0x115634b518da2593ea1eba3ea61e1e751eb7aab5","0x4385fb6db326ec442b45511ae28739f0a35039c3"]:
    d=rpc("eth_getCode",[a,"latest"]); code=(d or {}).get("result") or "0x"
    print(a,"len",(len(code)-2)//2,"code",code[:120])
    # nonce-ish: tx count via eth_getTransactionCount
    d2=rpc("eth_getTransactionCount",[a,"latest"]); print("   txcount",(d2 or {}).get("result"))
    try:
        p=subprocess.run(["curl","-s","--max-time","25","-A","Mozilla/5.0",f"https://core.avantisfi.com/user-data?trader={a}"],capture_output=True,text=True)
        u=json.loads(p.stdout); pos=u.get("positions",[])
        print("   BOOK pos",len(pos),"coll",round(sum(int(x['collateral'])/1e6 for x in pos),2),"pairs",sorted(set(x['pairIndex'] for x in pos))[:12])
    except Exception as e: print("   book fail",e)
