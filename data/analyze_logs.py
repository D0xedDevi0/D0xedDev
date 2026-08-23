import json, sys
from collections import Counter

path = sys.argv[1]
with open(path) as f:
    d = json.load(f)
if isinstance(d, list):
    logs = d
elif isinstance(d, dict):
    logs = d.get('result', d)
    if isinstance(logs, dict):
        logs = logs.get('data', [])
topic_counter = Counter()
blocks = set()
txs = set()
for l in logs:
    if isinstance(l, dict):
        tops = l.get('topics', [])
        topic_counter = Counter()
        if tops:
            # topic0 = event signature, topic1 = often indexed trader/address
            topic_counter[tops[0][:18]] += 1
            topic_counter['|'+tops[1][:14] if len(tops)>1 else '|none'] += 1
        for t in tops:
            topic_counter[t[:18]] += 1
        blocks.add(l.get('blockNumber',''))
        txs.add(l.get('transactionHash',''))
print("total log entries:", len(logs))
print("unique blocks:", len(blocks))
print("unique txs:", len(txs))
print("block range:", min(blocks), "-", max(blocks))
print()
for k,v in topic_counter.most_common():
    print(k, v)