import json, urllib.request, collections, sys
RPC="https://mainnet.base.org"
txs=[l.strip() for l in open('/opt/data/D0XEDDEV/data/.av_txs_12z') if l.strip()]
def batch(calls):
    body=json.dumps([{"jsonrpc":"2.0","id":i,"method":m,"params":p} for i,(m,p) in enumerate(calls)]).encode()
    req=urllib.request.Request(RPC,body,{"Content-Type":"application/json","User-Agent":"curl/8.5.0"})
    with urllib.request.urlopen(req,timeout=60) as r:
        out=json.load(r)
    res={}
    for o in out:
        res[o["id"]]=o.get("result")
    return [res.get(i) for i in range(len(calls))]
senders={}
for i in range(0,len(txs),50):
    chunk=txs[i:i+50]
    res=batch([("eth_getTransactionByHash",[t]) for t in chunk])
    for t,r in zip(chunk,res):
        if r: senders[t]=(r.get("from","").lower(), int(r.get("value","0x0"),16))
uniq=sorted(set(v[0] for v in senders.values()))
print("resolved",len(senders),"distinct_senders",len(uniq))
codes={}
for i in range(0,len(uniq),50):
    chunk=uniq[i:i+50]
    res=batch([("eth_getCode",[a,"latest"]) for a in chunk])
    for a,c in zip(chunk,res): codes[a]=c or "0x"
sc=[a for a,c in codes.items() if c not in ("0x","")]
print("contract/7702 senders:",len(sc))
for a in sc:
    print("  ",a,codes[a][:60])
open('/opt/data/D0XEDDEV/data/.av_senders_12z.json','w').write(json.dumps({"senders":senders,"codes":codes}))
