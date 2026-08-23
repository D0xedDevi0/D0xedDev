#!/usr/bin/env python3
import json, sys
d=json.load(sys.stdin)
def show(o, depth=0):
    if depth>6: return
    if isinstance(o, dict):
        for k,v in o.items():
            if isinstance(v,(dict,list)):
                print('  '*depth + k + ' ('+type(v).__name__+')')
                show(v, depth+1)
            else:
                s=str(v)
                print('  '*depth + k + ' = ' + s[:80])
    elif isinstance(o, list):
        for i,v in enumerate(o[:3]):
            print('  '*depth + f'[{i}]')
            show(v, depth+1)
show(d)
