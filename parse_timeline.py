import sys, json
d = json.load(sys.stdin)
if 'data' in d and isinstance(d['data'], list):
    for t in d['data']:
        print("ID:", t.get('id'), "|", (t.get('text') or '')[:140])
else:
    print(json.dumps(d)[:800])
