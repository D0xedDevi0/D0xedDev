import json, sys

path = sys.argv[1]
with open(path) as f:
    d = json.load(f)
print(json.dumps(d, indent=1)[:len(json.dumps(d))])