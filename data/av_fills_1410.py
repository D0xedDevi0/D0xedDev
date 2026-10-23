#!/usr/bin/env python3
import json, urllib.request
RPCS=["https://base.drpc.org","https://base-rpc.publicnode.com","https://1rpc.io/base"]
HDRS={"Content-Type":"application/json","User-Agent":"curl/8.5.0"}
USDC="0x833589fcd6edb6e08f4c7c32d4f71b54bda02913"
TR="0x44914408af82bc9983bbb330e3578e1105e11d4e"
def rpc(m,p):
    body=json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}).encode()
    last=None
    for u in RPCS:
        try:
            with urllib.request.urlopen(urllib.request.Request(u,body,HDRS),timeout=90) as r:
                j=json.load(r)
            if "error" in j: last=RuntimeError(str(j["error"])[:120]); continue
            return j["result"]
        except Exception as e: last=e
    raise last
def batch(calls,chunk=4):
    out=[]
    for i in range(0,len(calls),chunk):
        part=calls[i:i+chunk]
        body=json.dumps([{"jsonrpc":"2.0","id":n,"method":m,"params":p} for n,(m,p) in enumerate(part)]).encode()
        res=None
        for u in RPCS:
            try:
                with urllib.request.urlopen(urllib.request.Request(u,body,HDRS),timeout=90) as r: res=json.load(r); break
            except Exception: continue
        if res is None: out+=[None]*len(part); continue
        m={d.get("id"):d for d in res}
        out+=[(m.get(n) or {}).get("result") for n in range(len(part))]
    return out

tip=int(rpc("eth_blockNumber",[]),16)
span=5400; ch=1800; logs=[]
for s in range(0,span,ch):
    to=tip-s; fr=to-ch+1
    logs += rpc("eth_getLogs",[{"fromBlock":hex(fr),"toBlock":hex(to),"address":TR}]) or []
opens=[l for l in logs if l["topics"][0].startswith("0xba01428d")]
bytx={}
for l in opens: bytx.setdefault(l["transactionHash"], l)
hs=list(bytx)
print("tip",tip,"fills",len(hs))
txs=batch([("eth_getTransactionByHash",[h]) for h in hs])
recs=batch([("eth_getTransactionReceipt",[h]) for h in hs])
rows=[]
for h,t,r in zip(hs,txs,recs):
    if not t or not r: continue
    usd=0.0; parts=[]
    for l in r.get("logs",[]):
        if l["address"].lower()==USDC and len(l["topics"])>=3:
            val=int(l["data"],16)/1e6
            frm="0x"+l["topics"][1][-40:]
            to_="0x"+l["topics"][2][-40:]
            if to_.lower()==TR or frm.lower()==TR:
                parts.append((round(val,2),frm[:10],to_[:10]))
                if to_.lower()==TR: usd=max(usd,val)
    auth=t.get("authorizationList") or []
    delg=auth[0].get("address") if auth and isinstance(auth[0],dict) else None
    rows.append((h,int(t["blockNumber"],16),t["from"],t.get("type"),delg,round(usd,2),parts,len(bytx[h]["data"])))
rows.sort(key=lambda x:x[1])
for r in rows:
    print(f"blk {r[1]} {r[0][:18]} from {r[2]} type={r[3]} deleg={r[4]} usdc_to_TR={r[5]} datawords={r[7]//66}")
    print(f"    transfers={r[6]}")
tot=sum(x[5] for x in rows)
print(f"\nfills={len(rows)} total USDC-to-Trading={tot:.2f} maxsingle={max([x[5] for x in rows] or [0]):.2f}")
wallets_over_1k=len([x for x in rows if x[5]>=1000])
print("wallets with >=1k USDC in fill:",wallets_over_1k)
json.dump({"tip":tip,"rows":[(h,b,f,ty,d,u) for h,b,f,ty,d,u,_,_ in rows]}, open("fills.json","w"), indent=1)
