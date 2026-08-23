import sys, json, datetime
for p in sys.argv[1:]:
    print("=== ", p)
    d = json.load(open(p))
    users = {u['id']: u.get('username','?') for u in d.get('includes',{}).get('users',[])}
    for t in d.get('data',[]):
        txt = t.get('text','').replace('\n',' ')
        print(t.get('id'), '|', users.get(t.get('author_id')), '|', t.get('created_at','')[:16], '|', txt[:110])
