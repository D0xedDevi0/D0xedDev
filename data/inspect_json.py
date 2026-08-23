import sys, json
for p in sys.argv[1:]:
    print("=== ", p)
    try:
        d = json.load(open(p))
    except Exception as e:
        print("parse error", e)
        print(open(p).read()[:500])
        continue
    print("TOP KEYS:", list(d.keys()))
    print(json.dumps(d, indent=1)[:1500])
    print()
