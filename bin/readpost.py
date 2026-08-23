import sys, json
raw = sys.stdin.read()
try:
    d = json.loads(raw)
except Exception as e:
    print("JSON_ERR", e)
    print(raw[:2000])
    sys.exit(1)
# print compact
print(json.dumps(d, indent=2)[:4000])