import json, collections, sys
logs = json.load(open('/tmp/av_logs.json'))
print("total logs:", len(logs))
txs = set(l['transactionHash'] for l in logs)
print("distinct txs:", len(txs))
tc = collections.Counter(l['topics'][0][:10] for l in logs)
for t, c in tc.most_common(12):
    print(" topic", t, c)
ac = collections.Counter()
for l in logs:
    for t in l['topics'][1:]:
        if len(t) == 66:
            ac['0x' + t[-40:]] += 1
print("top indexed addrs:")
for a, c in ac.most_common(14):
    print("  ", a, c)
addrs = sorted(set(a for a, _ in ac.most_common(6)))
json.dump(addrs, open('/tmp/av_addrs.json', 'w'))
