#!/usr/bin/env python3
import re, sys
from collections import Counter, defaultdict

# Parse cast YAML-like logs: user address in topics[1] (32-byte padded), plus blockNumber, transactionHash
pat_topic = re.compile(r'^\s*0x000000000000000000000000([0-9a-f]{40})\s*$')
pat_block = re.compile(r'blockNumber:\s*(\d+)')
pat_tx = re.compile(r'transactionHash:\s*(0x[0-9a-f]+)')

blk = None
cur_tx = None
users = []      # (user, block, tx)
txusers = defaultdict(set)
block_users = defaultdict(int)

for line in sys.stdin:
    m = pat_tx.search(line)
    if m:
        cur_tx = m.group(1)
        continue
    m = pat_block.search(line)
    if m:
        blk = int(m.group(1))
        continue
    m = pat_topic.match(line)
    if m:
        user = '0x' + m.group(1)
        users.append(user)
        block_users[blk] += 1
        if cur_tx:
            txusers[user].add(cur_tx)

total = len(users)
print(f"TOTAL Trade-events (logs w/ user): {total}")
print(f"UNIQUE transactionHash: {len(set(t for txs in txusers.values() for t in txs))}")
print(f"UNIQUE users: {len(set(users))}")
print(f"UNIQUE blocks with activity: {len(block_users)}")

# Block range
if block_users:
    bs = sorted(block_users)
    print(f"block range active: {bs[0]} .. {bs[-1]}")

print("\n=== TOP USERS BY TRADE-EVENT COUNT ===")
c = Counter(users)
for u, n in c.most_common(20):
    nt = len(txusers.get(u, set()))
    print(f"  {u}  events={n}  txs={nt}")

print("\n=== BLOCKS WITH MOST ACTIVITY (spike detection) ===")
for b, n in sorted(block_users.items(), key=lambda x: -x[1])[:15]:
    print(f"  block {b}  events={n}")