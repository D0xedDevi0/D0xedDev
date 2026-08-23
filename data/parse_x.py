import json
for f in ['/opt/data/D0XEDDEV/data/xs2.json','/opt/data/D0XEDDEV/data/xs3.json']:
    print("=====", f, "=====")
    try:
        d=json.load(open(f))
    except Exception as e:
        print("ERR",e); continue
    data=d.get('data',d)
    tweets = data.get('includes',{}).get('tweets',[]) if isinstance(data,dict) else (data if isinstance(data,list) else [])
    if isinstance(data,list):
        tweets=data
    else:
        # maybe data is list directly
        tweets=data if isinstance(data,list) else []
    print("count:", len(tweets))
    for t in tweets[:10]:
        print(" ", t.get('created_at',''),'|',t.get('id',''),'|',(t.get('text','') or '')[:100].replace('\n',' '))
