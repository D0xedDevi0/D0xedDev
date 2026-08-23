import json, sys
path = sys.argv[1]
with open(path) as f:
    d = json.load(f)
# print first entry full
print(json.dumps(d[0], indent=1))
print('KEYS of entry:', list(d[0].keys()))
