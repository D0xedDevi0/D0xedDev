#!/usr/bin/env python3
import sys, json
d=json.load(open(sys.argv[1]))
target=sys.argv[2] if len(sys.argv)>2 else None
def walk(o,path=""):
    if isinstance(o,dict):
        if 'id_str' in o and o['id_str']==target:
            print("FOUND at", path)
            print("  created_at:", o.get('created_at'))
            print("  text:", (o.get('full_text') or o.get('text'))[:300])
            print("  fav:", o.get('favorite_count'))
            print("  rt:", o.get('retweet_count'))
        for k,v in o.items():
            walk(v, path+"/"+k)
    elif isinstance(o,list):
        for i,v in enumerate(o):
            walk(v, path+f"[{i}]")
walk(d)
