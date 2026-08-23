#!/usr/bin/env python3
import sys, json
d = json.load(sys.stdin)
data = d.get('data', [])
if isinstance(data, dict):
    data = [data]
out=[]
for t in data:
    if isinstance(t, dict) and ('text' in t or 'full_text' in t):
        out.append((t.get('id') or t.get('id_str'), t.get('created_at',''), (t.get('text') or t.get('full_text','')).replace('\n',' ')[:250]))
for tid,ts,txt in out:
    print(f"{tid} | {ts} | {txt}")
if not out:
    print(json.dumps(d)[:600])
