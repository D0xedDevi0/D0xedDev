import subprocess, json
with open('/opt/data/D0XEDDEV/data/timeline.json') as f:
    d=json.load(f)
data=d.get('data',d)
print('D0XedDevi0 last posts:')
if isinstance(data,list):
    for t in data[:5]:
        print(' ',t.get('id'),'|',(t.get('text') or '')[:90].replace('\n',' '))