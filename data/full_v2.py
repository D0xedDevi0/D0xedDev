import sys, json
d = json.load(open(sys.argv[1]))
users = {u['id']: u.get('username','?') for u in d.get('includes',{}).get('users',[])}
for t in d.get('data',[]):
    print("---", t.get('id'), '|', users.get(t.get('author_id')), '|', t.get('created_at','')[:16])
    print(t.get('text',''))
