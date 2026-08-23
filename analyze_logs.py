import json, sys
from collections import Counter
d=json.load(open('/opt/data/D0XEDDEV/logs.json'))
entries = d if isinstance(d,list) else d.get('result',[])
print("total logs:", len(entries))
topics=Counter()
for e in entries:
    t=e.get('topics',[])
    if t: topics[t[0]]+=1
for k,v in topics.most_common(25):
    print(v, k)
