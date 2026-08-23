import json
from collections import Counter
data=json.load(open('/opt/data/D0XEDDEV/data/avlogs.json'))
logs=data if isinstance(data,list) else data.get('data',data.get('result',[]))
print('total logs:', len(logs))
h=Counter(l.get('transactionHash') for l in logs)
w=Counter(int(l['blockNumber'],16)//200 for l in logs)
print('unique senders:', len(h))
print('per-200-blk trade windows (latest first):', dict(sorted(w.items(),reverse=True)[:12]))
print('top senders:', h.most_common(6))
last=int(logs[0]['blockNumber'],16)
for span in [800,1600,3000]:
    c=sum(1 for l in logs if int(l['blockNumber'],16)>=last-span)
    print('logs in last %s blocks: %s'%(span,c))