import json
d = json.load(open('/tmp/avs.json'))
print("TOTAL:", len(d.get('data', [])))
for p in d.get('data', [])[:15]:
    print(p.get('created_at','?'), '|', p.get('id','?'), '|', p.get('text','')[:160].replace('\n',' '))
