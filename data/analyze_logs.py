import json
from collections import Counter
logs=json.load(open('/tmp/av_logs.json'))
print('total logs last ~1.7h:', len(logs))
top=Counter()
traders=Counter()
for l in logs:
    ts=l.get('topics',[])
    if ts:
        top[ts[0]]+=1
        if len(ts)>1:
            traders['0x'+ts[1][-40:]]+=1
print('top events:')
for s,c in top.most_common(5):
    print(' ',c,s)
print('top traders (by event count):')
for t,c in traders.most_common(8):
    print(' ',c,t)
