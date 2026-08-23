import json
d = json.load(open('/tmp/tl.json'))
data = d.get('data', d)
if isinstance(data, dict):
    data = data.get('data', data)
    if isinstance(data, dict):
        for t in data.get('includes', {}).get('tweets', []):
            print(t.get('created_at',''), '|', t.get('id',''), '|', (t.get('text','') or '')[:90].replace('\n',' '))
        print('KEYS', list(data.keys()))
        raise SystemExit
for t in (data if isinstance(data, list) else []):
    print(t.get('created_at',''),'|',t.get('id',''),'|',(t.get('text','') or '')[:90].replace('\n',' '))
