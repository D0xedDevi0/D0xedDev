import json,urllib.request,collections
RPC="https://mainnet.base.org"
txs=json.load(open('trade_txs.json'))
def rpc(method,params):
    req=urllib.request.Request(RPC,data=json.dumps({"jsonrpc":"2.0","id":1,"method":method,"params":params}).encode(),headers={"Content-Type":"application/json"})
    with urllib.request.urlopen(req,timeout=20) as r:
        return json.load(r)
senders=[]
for i,tx in enumerate(txs):
    r=rpc("eth_getTransactionByHash",[tx])
    if r and r.get('result'):
        senders.append((tx,r['result']['from']))
    if i%50==0: print("progress",i,flush=True)
cnt=collections.Counter(s for _,s in senders)
print("=== senders top ===")
for s,c in cnt.most_common(20):
    print(c, s)
json.dump([s for _,s in senders],open('trade_senders.json','w'))
