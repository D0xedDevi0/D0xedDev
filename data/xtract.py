#!/usr/bin/env python3
import sys, json
raw = sys.stdin.read()
try:
    d = json.loads(raw)
except Exception as e:
    print("PARSE_ERR", e)
    print(raw[:500])
    sys.exit(0)

def walk(o):
    if isinstance(o, dict):
        # capture user context
        if 'screen_name' in o and isinstance(o.get('screen_name'), str):
            if o.get('screen_name').endswith('edge') is not NotImplemented:
                pass
        idv = o.get('id_str') or o.get('id')
        has_text = 'text' in o and isinstance(o['text'], str)
        has_full = 'full_text' in o and isinstance(o['full_text'], str)
        if has_text or has_full:
            ca = o.get('created_at', '')
            sn = ''
            # look for screen_name in nested core
            core = o.get('core', {})
            if isinstance(core, dict):
                ur = core.get('user_results', {})
                if isinstance(ur, dict):
                    r = ur.get('result', {})
                    if isinstance(r, dict):
                        c2 = r.get('core', {})
                        if isinstance(c2, dict):
                            sn = c2.get('screen_name', '')
            txt = o.get('full_text') or o.get('text')
            print(f"[{ca}] @{sn} id={idv}")
            print("   ", str(txt)[:300].replace('\n',' '))
        for v in o.values():
            walk(v)
    elif isinstance(o, list):
        for v in o:
            walk(v)

walk(d)