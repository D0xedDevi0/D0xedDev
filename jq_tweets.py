#!/usr/bin/env python3
import sys, json
try:
    d = json.load(sys.stdin)
except Exception as e:
    print("JSON_PARSE_ERR", e); sys.exit(0)
def walk(o):
    # find list of tweet dicts with id_str + full_text
    found = []
    if isinstance(o, dict):
        if 'id_str' in o and ('full_text' in o or 'text' in o):
            t = o.get('full_text') or o.get('text','')
            found.append((o.get('id_str'), t))
        for v in o.values():
            found += walk(v)
    elif isinstance(o, list):
        for v in o:
            found += walk(v)
    return found
tweets = walk(d)
seen = set()
for tid, txt in tweets:
    if tid in seen: continue
    seen.add(tid)
    print(tid, '|', txt[:160].replace('\n',' '))
if not tweets:
    print(json.dumps(d)[:500])
