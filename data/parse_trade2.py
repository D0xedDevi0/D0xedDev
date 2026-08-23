import json
from collections import Counter
logs=json.load(open('/opt/data/D0XEDDEV/data/logs.json'))
TRADE='0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3'
HEAD=50150838
tr=[l for l in logs if l.get('topics',[''])[0]==TRADE]
print('total trades in 8k window:', len(tr))
# recency
recent_1k=[l for l in tr if HEAD-int(l['blockNumber'],16)<=1000]
recent_2k=[l for l in tr if HEAD-int(l['blockNumber'],16)<=2000]
recent_3k=[l for l in tr if HEAD-int(l['blockNumber'],16)<=3000]
recent_4k=[l for l in tr if HEAD-int(l['blockNumber'],16)<=4000]
print('trades last 1k:',len(recent_1k),'2k:',len(recent_2k),'3k:',len(recent_3k),'4k:',len(recent_4k))
# trader distribution in last 4k
traders=Counter(l.get('topics',[''])[1] for l in recent_4k)
print('distinct traders (last 4k):', len(traders))
for a,c in traders.most_common(8): print(' ', a, c)
