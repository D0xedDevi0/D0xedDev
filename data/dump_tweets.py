import sys, json
for p in sys.argv[1:]:
    print("=== ", p)
    d = json.load(open(p))
    def walk(x, depth=0, path=""):
        if isinstance(x, dict):
            if x.get('__typename') == 'Tweet':
                r = x
                txt = (r.get('legacy', {}).get('full_text') or '')[:100].replace('\n',' ')
                print('TWEET', r.get('rest_id'), '|', txt)
            for k, v in x.items():
                walk(v, depth+1, path+"/"+k)
        elif isinstance(x, list):
            for v in x:
                walk(v, depth+1, path)
    walk(d)
