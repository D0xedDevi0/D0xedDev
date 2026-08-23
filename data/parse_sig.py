import json
logs=json.load(open('/opt/data/D0XEDDEV/data/logs.json'))
print('total', len(logs))
from collections import Counter
sig=Counter(l.get('topics',[''])[0] for l in logs)
for s,c in sig.most_common(6):
    print('SIG', s[:20], 'count', c)
    ex=[l for l in logs if l.get('topics',[''])[0]==s][:2]
    for l in ex:
        print('  block',l['blockNumber'],'topics',[t[:20] for t in l.get('topics',[])], 'n_topics', len(l.get('topics',[])))
