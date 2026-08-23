#!/usr/bin/env python3
import sys, json, collections
raw=open(sys.argv[1]).read()
logs=json.loads(raw)
# logs could be list or dict with result
if isinstance(logs,dict):
    logs=logs.get('result', logs.get('data',[]))
print("num logs:", len(logs))
if not logs:
    print("SAMPLE:", raw[:500]); sys.exit(0)
print("sample keys:", list(logs[0].keys()) if isinstance(logs[0],dict) else type(logs[0]))
# Count unique topics / addresses
from collections import Counter
addr=Counter()
txhashes=Counter()
# gather fields
if isinstance(logs[0],dict) and 'topics' in logs[0]:
    for l in logs:
        addr[l.get('address')]+=1
        txhashes[l.get('transactionHash')]+=1
    print("unique tx:", len(txhashes))
    print("top addresses:")
    for a,c in addr.most_common(10):
        print("  ", a, c)
    # print newest few logs with blockNumber
    print("\n--- recent logs (first 10 by array order) ---")
    for l in logs[:10]:
        print("blk", l.get('blockNumber'), "tx", l.get('transactionHash'), "addr", l.get('address'))
        print("  topics:", [t[:20] for t in l.get('topics',[])])
        print("  data:", (l.get('data') or '')[:80])
else:
    print(raw[:800])
