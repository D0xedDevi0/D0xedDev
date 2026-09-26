#!/usr/bin/env python3
import subprocess, os, json, time

env = dict(os.environ)
env['HOME'] = '/opt/data'
BASE = '/opt/data/D0XEDDEV'

results = []
for name in ['.wave-post1.txt', '.wave-post2.txt']:
    text = open(os.path.join(BASE, name)).read().strip()
    ids = []
    for attempt in range(3):
        r = subprocess.run(['xurl', 'post', text], env=env,
                           capture_output=True, text=True)
        out = (r.stdout or '').strip()
        ident = None
        try:
            j = json.loads(out)
            ident = (j.get('data') or {}).get('id')
            if ident is None and j.get('errors'):
                print(name, 'API ERROR:', out[:300])
                break
        except Exception:
            print(name, 'unparsed out:', out[:300], 'stderr:', (r.stderr or '')[:200])
        if ident:
            ids.append(ident)
            break
        print(name, 'attempt', attempt + 1, 'no id, retrying in 30s | out:', out[:200])
        time.sleep(30)
    results.append({'file': name, 'ids': ids, 'text': text})
    time.sleep(5)

for res in results:
    print('=== ', res['file'], res['ids'])
    for ident in res['ids']:
        rr = subprocess.run(['xurl', 'read', ident], env=env,
                            capture_output=True, text=True)
        try:
            j = json.loads(rr.stdout)
            d = j.get('data', {})
            t = d.get('text', '')
            note = ''
            nt = d.get('note_tweet')
            if nt:
                note = nt.get('text', '')
            final = note or t
            print('id', ident, '| utf16', len(final.encode('utf-16-le')) // 2,
                  '| match', final.strip() == res['text'].strip())
            print(final)
        except Exception as e:
            print('read parse fail', e, (rr.stdout or '')[:300])

json.dump(results, open(os.path.join(BASE, '.wave-last-run.json'), 'w'), indent=1)
