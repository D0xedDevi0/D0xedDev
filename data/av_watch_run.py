import json,urllib.request,collections,time
ADDR="0x44914408af82bC9983bbb330e3578E1105e11d4e"
def get(u):
    r=urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0"})
    return json.load(urllib.request.urlopen(r,timeout=30))
try:
    d=get(f"https://base.blockscout.com/api/v2/addresses/{ADDR}/transactions?filter=to")
    items=d.get("items",[])
    print("txs:",len(items),"next:",bool(d.get("next_page_params")))
    cont=0; senders=collections.Counter(); methods=collections.Counter()
    for t in items:
        f=t.get("from",{})
        if f.get("is_contract"): cont+=1; print("CONTRACT SENDER:",f.get("hash"),t.get("method"))
        senders[f.get("hash")]+=1
        methods[t.get("method")]+=1
    print("unique_senders:",len(senders),"contract_senders:",cont)
    print("methods:",methods.most_common(8))
    print("newest:",items[0].get("timestamp") if items else None)
    print("oldest:",items[-1].get("timestamp") if items else None)
except Exception as e:
    print("ERR",e)
