import json
d=json.load(open('/opt/data/D0XEDDEV/data/mytweets.json'))
data = d.get('data', d)
if isinstance(data, dict): data = data.get('data', [])
for t in data:
    print(t.get('created_at'), t.get('id'), '|', t.get('text','')[:80].replace('\n',' '))
