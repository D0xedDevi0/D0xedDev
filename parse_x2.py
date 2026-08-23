#!/usr/bin/env python3
import sys, json, re
d = json.load(sys.stdin)
out = []
def walk(o, depth=0):
    if isinstance(o, dict):
        # tweet result node
        if 'legacy' in o and isinstance(o['legacy'], dict) and 'full_text' in o['legacy']:
            leg = o['legacy']
            out.append((leg.get('id_str'), leg.get('created_at',''), leg.get('full_text','').replace('\n',' ')[:200]))
        for v in o.values():
            walk(v, depth+1)
    elif isinstance(o, list):
        for v in o:
            walk(v, depth+1)
walk(d)
seen=set()
for tid,ts,txt in out:
    if tid in seen: continue
    seen.add(tid)
    print(f"{tid} | {ts} | {txt}")
if not out:
    print("NO_LEGACY_FOUND")
    print(json.dumps(d)[:800])
