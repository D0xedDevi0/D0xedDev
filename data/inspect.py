#!/usr/bin/env python3
import json, sys
p = sys.argv[1]
d = json.load(open(p))

def walk(x):
    # find created_at and text within nested data
    found_txt = None
    found_cr = None
    if isinstance(x, dict):
        if 'text' in x and isinstance(x['text'], str):
            found_txt = x['text']
        if 'created_at' in x:
            found_cr = x['created_at']
        for v in x.values():
            a, b = walk(v)
            found_txt = found_txt or a
            found_cr = found_cr or b
    elif isinstance(x, list):
        for v in x:
            a, b = walk(v)
            found_txt = found_txt or a
            found_cr = found_cr or b
    return found_txt, found_cr

t, c = walk(d)
print("CREATED:", c)
print("TEXT:", (t or "")[:300])
print("---TOP KEYS:", list(d.keys()))
