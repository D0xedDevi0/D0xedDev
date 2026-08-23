import yaml, collections
from collections import Counter

with open('/tmp/av_logs_cur.yaml') as f:
    logs = yaml.safe_load(f)

tx_by_hash = {}
for l in logs:
    tx = l['transactionHash']
    e = tx_by_hash.setdefault(tx, {'blockNumber': l['blockNumber'], 'count': 0, 'topic': l['topics'][0] if l['topics'] else ''})
    e['count'] += 1

print("Total logs:", len(logs))
print("Unique tx hashes:", len(tx_by_hash))

blocks = sorted(set(l['blockNumber'] for l in logs))
print("Block range:", blocks[0], "-", blocks[-1], "(" + str(blocks[-1]-blocks[0]) + " blocks)")

# Spike detection: trade volume over block windows (5000 blocks ~1.3h)
bn = sorted(l['blockNumber'] for l in logs)
from_block = bn[0]
bucket = collections.defaultdict(int)
for b in bn:
    bucket[(b - from_block)//5000] += 1
print("Trades per ~5000-block window (from", from_block, "):")
for k in sorted(bucket):
    print("  window", k, "=>", bucket[k], "trades")

# Top topics (events)
tc = Counter(l['topics'][0] if l['topics'] else '' for l in logs)
print("\nTop event topics:")
for t,c in tc.most_common(5):
    print(f"  {c}x {t}")

# Recent (last 2000 blocks) tx hashes list for sender lookup
recent_cutoff = blocks[-1] - 2000
recent_txs = sorted(set(l['transactionHash'] for l in logs if l['blockNumber'] >= recent_cutoff))
print(f"\nRecent tx hashes (last 2000 blocks, {len(recent_txs)}): saved below")
with open('/tmp/recent_txs.txt','w') as f:
    for t in recent_txs:
        f.write(t+'\n')

# Also save all unique tx for sender attribution
with open('/tmp/all_txs.txt','w') as f:
    for t in tx_by_hash:
        f.write(t+'\n')