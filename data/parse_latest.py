import json
logs=json.load(open('/opt/data/D0XEDDEV/data/logs.json'))
# latest blocks
blocks=sorted({int(l['blockNumber'],16) for l in logs})
print('latest 10 blocks with events:', [hex(b) for b in blocks[-10:]])
latest=max(blocks)
latest_logs=[l for l in logs if int(l['blockNumber'],16)>=latest-50]
print('num logs in last 50 blocks:', len(latest_logs))
from collections import Counter
sig=Counter(l.get('topics',[''])[0] for l in latest_logs)
for s,c in sig.most_common(6): print(c, s[:20])
# senders of latest logs
addrs=Counter(l.get('address','') for l in latest_logs)
for a,c in addrs.most_common(6): print(c, a)
