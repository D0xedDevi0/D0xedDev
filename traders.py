#!/usr/bin/env python3
import sys, json, collections
logs=json.load(open(sys.argv[1]))
# topic[0] = event sig, topic[1] = trader
by_trader=collections.defaultdict(list)
for l in logs:
    t=l.get('topics',[])
    if len(t)>1:
        addr='0x'+t[1][-40:]
        by_trader[addr].append(l)
print("=== trade events by trader (topic[1]) ===")
for addr,ls in sorted(by_trader.items(), key=lambda x:-len(x[1])):
    print(f"{addr}  events={len(ls)}  blk0={int(ls[0]['blockNumber'],16)} tx0={ls[0]['transactionHash'][:12]}")
print("\ntotal unique traders:", len(by_trader), "total events:", len(logs))
