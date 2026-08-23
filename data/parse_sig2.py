import json
logs=json.load(open('/opt/data/D0XEDDEV/data/logs.json'))
from collections import Counter
sig=Counter(l.get('topics',[''])[0] for l in logs)
for s,c in sig.most_common(4):
    print('FULL SIG', s, 'len', len(s), 'count', c)
# find max block
blocks=[int(l['blockNumber'],16) for l in logs]
print('min block', min(blocks), 'max block', max(blocks))
# get full topics of a 0xdf4eefe4 log
ex=[l for l in logs if l.get('topics',[''])[0].startswith('0xdf4eefe4')][:1]
for l in ex:
    print('full topics:', l.get('topics',[]))
    print('data head:', l.get('data','')[:100])
