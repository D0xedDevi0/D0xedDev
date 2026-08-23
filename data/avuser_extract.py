#!/usr/bin/env python3
import json, sys
d = json.load(sys.stdin)
found = []
def walk(o):
    if isinstance(o, dict):
        if 'screen_name' in o and isinstance(o['screen_name'], str) and 'created_at' in o:
            pass
        if ('full_text' in o) or ('text' in o and isinstance(o['text'], str) and len(o['text'])>20):
            pass
        ca = o.get('created_at')
        if isinstance(ca, str) and '2026' in ca:
            idv = o.get('id_str') or o.get('id')
            sn = ''
            core = o.get('core',{})
            # find screen_name anywhere
            txt = o.get('full_text') or o.get('text')
            if isinstance(txt,str):
                found.append((ca, sn, idv, txt[:200]))
        for v in o.values():
            walk(v)
    elif isinstance(o, list):
        for v in o:
            walk(v)
walk(d)
seen=set()
for ca,sn,idv,txt in found:
    key=(idv,txt[:40])
    if key in seen: continue
    seen.add(key)
    print(f"[{ca}] id={idv}\n   {txt.replace(chr(10),' ')}")
    if len(seen)>=25: break
if not seen:
    print("NO 2026 tweets found in user object - check structure")
    # dump top-level keys
    print("top keys:", list(d.keys())[:20])