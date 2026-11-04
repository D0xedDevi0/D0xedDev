import json, subprocess, collections
RPC="https://base-rpc.publicnode.com"
ROUTER="0x44914408af82bC9983bbb330e3578E1105e11d4e"
PREV=53135288
def rpc(m,p,url=RPC,tries=4):
    for _ in range(tries):
        q=subprocess.run(["curl","-s","--max-time","45","-H","Content-Type: application/json","-A","Mozilla/5.0","-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}),url],capture_output=True,text=True)
        try: d=json.loads(q.stdout)
        except Exception: continue
        if d and ("result" in d or "error" in d): return d
    return None
tip=int(rpc("eth_blockNumber",[])["result"],16)
logs=[]
frm=PREV
while frm<=tip:
    to=min(frm+998,tip)
    d=rpc("eth_getLogs",[{"address":ROUTER,"fromBlock":hex(frm),"toBlock":hex(to)}])
    if d and "result" in d: logs.extend(d["result"])
    frm=to+1
print("window",PREV,tip,"logs",len(logs))
SIG={"0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3":"MOI/open-intent",
"0xca8dd8eee3a23e5897937aab3e6b92e8484502e4edcd4e4c24571a30c4a15b4a":"?ca8dd8ee",
"0xd0ac65cbccd4e7062356a9be37735153d991bdc4de08f024a8fffc0600f70488":"?d0ac65cb",
"0xa2cf00f7fcc0fcd3fa24dd373e9d5ea2af242ff9e4dfbf8ab0f289c66d8b556a":"limit-init?",
"0x001b4f0a0777f62a0f1b70e958fbbf0f2465ea20b25e5809b18a72a685905fe3":"limit-init?",
"0x0e81eb0b9b7fc647560aa37f95212e9a576ae39d2ddc79246186b81dbf67f382":"paired-a",
"0x8bf058997b307e03a787dbfaa1bb3bd64dac2642c0808c8f8d3472546b42491d":"paired-b",
"0xba01428df926e7985ce9ea864854311888230af3154a3b78b30b8c91cc32932b":"?ba01428d"}
for who in ["0xae35a06083d49ad31162e0efa32842287108c390","0x0915deb3ad5b7ca1c7e8b4d4074463a82eac3421","0xd52a9faddcd2bbc19c210fe8c9f877d6f724e5c9"]:
    ev=[e for e in logs if len(e.get("topics") or [])>1 and str(e["topics"][1]).lower().endswith(who[2:].lower())]
    c=collections.Counter(SIG.get(e["topics"][0], e["topics"][0][:10]) for e in ev)
    blks=[int(e["blockNumber"],16) for e in ev]
    print("\n",who,"events",len(ev),"blk range",min(blks) if blks else None,max(blks) if blks else None)
    for k,v in c.most_common(): print("   ",k,v)
    # decode MOI collateral for this sender
    for e in ev:
        if e["topics"][0]==list(SIG)[0]:
            data=e.get("data","0x")[2:]; w=[data[i:i+64] for i in range(0,len(data),64)]
            if len(w)>=7:
                print("     open pair",int(w[0],16),"coll",int(w[6],16)/1e6,"blk",int(e["blockNumber"],16))
