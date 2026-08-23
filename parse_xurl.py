#!/usr/bin/env python3
import sys, json
d = json.load(sys.stdin)
def walk(x):
    if isinstance(x, dict):
        if 'text' in x and ('id' in x or 'id_str' in x):
            return [(x.get('id_str') or x.get('id'), x['text'])]
        out=[]
        for v in x.values():
            out+=walk(v)
        return out
    if isinstance(x, list):
        out=[]
        for v in x:
            out+=walk(v)
        return out
    return []
seen=set()
for pid,t in walk(d):
    if pid in seen: continue
    seen.add(pid)
    print(pid, '|', t[:150].replace('\n',' '))
