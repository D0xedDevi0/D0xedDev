#!/usr/bin/env python3
import sys, json
d=json.load(sys.stdin)
data=d.get('data',[])
for t in data if isinstance(data,list) else [data]:
    if isinstance(t,dict):
        print("ID:", t.get('id'))
        print("created:", t.get('created_at'))
        print("text:", t.get('text'))
        pm=t.get('public_metrics') or t.get('public_metrics')
        print("metrics:", json.dumps(t.get('public_metrics')) if t.get('public_metrics') else "N/A")
        print("user:", (t.get('user') or {}).get('screen_name') or t.get('author_id'))
        ents=t.get('entities',{})
        for m in ents.get('user_mentions',[]):
            print("MENTION:", m.get('screen_name'))
