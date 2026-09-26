#!/usr/bin/env python3
import json, subprocess, os, sys

env = dict(os.environ); env['HOME'] = '/opt/data'

def walk(o, key):
    if isinstance(o, dict):
        if key in o:
            yield o[key]
        for v in o.values():
            yield from walk(v, key)
    elif isinstance(o, list):
        for v in o:
            yield from walk(v, key)

for ident in sys.argv[1:]:
    r = subprocess.run(['xurl', 'read', ident], env=env, capture_output=True, text=True)
    try:
        j = json.loads(r.stdout)
    except Exception:
        print(ident, 'unparseable', r.stdout[:200]); continue
    texts = list(walk(j, 'full_text'))
    notes = list(walk(j, 'note_tweet'))
    note_texts = []
    for n in notes:
        note_texts.extend(list(walk(n, 'text')))
    body = note_texts[0] if note_texts else (texts[0] if texts else '')
    print(ident, '| utf16', len(body.encode('utf-16-le'))//2, '| ids_found', len(texts))
    print(body)
    print('---')
