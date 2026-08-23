#!/usr/bin/env python3
import json
from collections import Counter
data=json.load(open('/tmp/avl_logs.json','r'))
logs=data if isinstance(data,list) else data.get('result',[])
TRADE='0xdf4eefe4'
def bn(l): return int(l.get('blockNumber','0x0'),16)
hist=Counter()
for l in logs:
    if (l.get('topics') or [''])[0]==TRADE:
        hist[bn(l)//1000] +=1
print("trade events by thousand-block bucket (last bucket = most recent):")
for k in sorted(hist):
    print(k, hist[k])