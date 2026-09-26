import json, collections, subprocess, os
p='/opt/data/D0XEDDEV/data/av_logs_12z.json'
lines=[l for l in open(p).read().split('\n') if l.strip()]
topics=collections.Counter(); txs=set(); senders=collections.Counter()
blocks=[]
for l in lines:
    try: d=json.loads(l)
    except: continue
    topics[d.get('topics',[None])[0]]+=1
    txs.add(d.get('transactionHash'))
    blocks.append(int(d.get('blockNumber'),16))
print("logs",len(lines),"distinct_txs",len(txs))
print("blocks",min(blocks) if blocks else None,max(blocks) if blocks else None)
print("tip",open('/opt/data/D0XEDDEV/data/.av_tip_tmp').read().strip())
for t,c in topics.most_common(): print(t,c)
open('/opt/data/D0XEDDEV/data/.av_txs_12z','w').write('\n'.join(sorted(txs)))
print("txs written", len(txs))
