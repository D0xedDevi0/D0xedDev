#!/usr/bin/env python3
import json, sys

path = sys.argv[1] if len(sys.argv) > 1 else '/opt/data/D0XEDDEV/skills/social-engine/data/posted-tweets.json'
with open(path) as f:
    d = json.load(f)
print('total entries:', len(d))
for t in d[-10:]:
    print(t['id'][:12], '|', t.get('style', '?'), '|', t.get('topic', '?'), '|', (t.get('text', '') or '')[:70].replace('\n', ' '))
