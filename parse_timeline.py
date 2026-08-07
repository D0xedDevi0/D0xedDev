#!/usr/bin/env python3
import sys, json

raw = sys.stdin.read()
try:
    data = json.loads(raw)
except Exception as e:
    print('PARSE FAIL:', raw[:500])
    sys.exit(1)
items = data.get('data', [])
if not items:
    print('no timeline items')
for t in items:
    text = (t.get('text', '') or '').replace('\n', ' ')
    print(t.get('id', '?')[:12], '|', text[:90])
