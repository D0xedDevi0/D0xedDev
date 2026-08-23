import json, sys
from collections import Counter

logs = json.load(open('/tmp/trading_logs.json'))
print("total log entries:", len(logs))

# sort by block
logs.sort(key=lambda x: int(x['blockNumber'], 16))

sigs = Counter()
blocks = Counter()
last = logs[-10:]
print("\n--- 10 most recent log entries ---")
for e in last:
    bn = int(e['blockNumber'], 16)
    tx = e.get('transactionHash','')[:10]
    t0 = e['topics'][0][:14]
    sigs[t0] += 1
    blocks[bn] += 1
    print(f"blk={bn} tx={tx} sig={t0}")

print("\n--- distinct sigs (top 12) ---")
all_sigs = Counter(e['topics'][0] for e in logs)
for s,c in all_sigs.most_common(12):
    print(f"{c:6d} {s}")

print("\n--- block range ---")
print("first block:", int(logs[0]['blockNumber'],16))
print("last block:", int(logs[-1]['blockNumber'],16))
print("distinct blocks:", len(blocks))
