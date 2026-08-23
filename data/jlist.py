import json, sys
path = sys.argv[1]
with open(path) as f:
    d = json.load(f)
data = d.get('data', d)
if isinstance(data, list):
    for t in data:
        txt = (t.get('text') or '')[:160].replace('\n', ' ')
        print(t.get('id'), '|', t.get('created_at'), '|', txt)
else:
    print(json.dumps(d)[:2500])
