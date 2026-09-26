import json, collections
d = json.load(open('/tmp/av_logs_cur.json'))
target = '0x74b2cb121fc5b057dd66b582dfc263153263104b'
pos = collections.Counter()
t0 = collections.Counter()
for l in d:
    for i, t in enumerate(l['topics'][1:], start=1):
        if len(t) == 66 and ('0x' + t[-40:]) == target:
            pos[i] += 1
            t0[l['topics'][0][:12]] += 1
print("positions:", pos)
print("topic0 count:", t0)
# sample a log
for l in d:
    if any(len(t) == 66 and ('0x' + t[-40:]) == target for t in l['topics'][1:]):
        print(json.dumps(l)[:400])
        break
