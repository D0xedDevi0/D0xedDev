#!/usr/bin/env python3
import json
from collections import Counter
data=json.load(open('/tmp/avl_logs.json','r'))
logs=data if isinstance(data,list) else data.get('result',[])
print("type logs:", type(logs), "len:", len(logs))
c=Counter((l.get('topics') or [''])[0] for l in logs)
print("trade count:", c['0xdf4eefe4'])
n=0
for l in logs:
    if 'df4eefe4' in (l.get('topics') or [''])[0]:
        n+=1
        if n<=2:
            print("SAMPLE trade log keys:", l.keys())
            print("  blockNumber:", l.get('blockNumber'), "tx:", l.get('transactionHash'))
print("matched:", n)