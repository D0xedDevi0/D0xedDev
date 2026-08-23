#!/usr/bin/env python3
import sys, json
d = json.load(sys.stdin)
data = d.get('data')
if not data:
    print('NO DATA', json.dumps(d)[:300]); sys.exit()
for t in data:
    u = t.get('legacy', {}) or {}
    txt = u.get('full_text', '')[:250]
    print('ID', t.get('id'), '| likes', u.get('favorite_count'), '| rt', u.get('retweet_count'),
          '| by', (u.get('user',{}) or {}).get('screen_name'), '|', txt.replace(chr(10), ' '))
