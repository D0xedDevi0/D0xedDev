#!/usr/bin/env python3
import sys, json
d=json.load(open(sys.argv[1]))
def find(o,k):
    r=[]
    if isinstance(o,dict):
        for kk,v in o.items():
            if kk==k: r.append(v)
            r+=find(v,k)
    elif isinstance(o,list):
        for v in o: r+=find(v,k)
    return r
print("=== top keys:", list(d.keys()))
print("=== created_at:", find(d,'created_at')[:5])
print("=== like counts:", find(d,'like_count')[:5])
print("=== favorite:", find(d,'favorite_count')[:5])
print("=== id occurrences:", find(d,'id_str')[:10])
print("=== screen_name:", find(d,'screen_name')[:5])
