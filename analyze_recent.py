#!/usr/bin/env python3
import sys, json, collections
logs=json.load(open(sys.argv[1]))
# Determine latest block
latest = max(int(l['blockNumber'],16) for l in logs)
print("latest block:", latest)
# group events by trader, count and last block
by_trader=collections.defaultdict(list)
for l in logs:
    t=l.get('topics',[])
    addr='0x'+t[1][-40:] if len(t)>1 else '?'
    by_trader[addr].append(l)
print("\n=== TOP ACTIVE TRADERS (sorted by events) ===")
for addr,ls in sorted(by_trader.items(), key=lambda x:-len(x[1])):
    blocks=[int(x['blockNumber'],16) for x in ls]
    # how recent is last activity (blocks ago from latest)
    age = latest - max(blocks)
    print(f"{addr}  n={len(ls)}  last_blocks_ago={age}")
# Print raw data of a few events for size decoding
print("\n=== sample event data (top trader) ===")
for l in by_trader['0x673f1ab0d9e7cea0e7e5d50c9b0dbf597b0cb312'][:3]:
    d=l['data']
    print("block", int(l['blockNumber'],16), "tx", l['transactionHash'][:14])
    # print 32-byte words
    words=[d[i:i+64] for i in range(2, len(d), 64)]
    for i,w in enumerate(words):
        val=int(w,16)
        print(f"  w{i}: {w[:16]}...={val}")
