#!/usr/bin/env python3
import json, subprocess

RPC = "https://mainnet.base.org"
senders = json.load(open('/opt/data/D0XEDDEV/data/recent_senders.json'))
from collections import Counter
c = Counter(x[1] for x in senders if x[1] not in ('ERR',''))
addrs = [a for a,_ in c.most_common(40)]
res = []
for a in addrs:
    try:
        r = subprocess.run(["cast","code",a,"-r",RPC],
                           capture_output=True,text=True,timeout=30)
        code = r.stdout.strip()
        is_contract = code.startswith("0x") and len(code) > 2
        res.append((a, c[a], is_contract, len(code)))
    except Exception as e:
        res.append((a, c[a], 'ERR', 0))
print("ADDR | #TXS | CONTRACT? | codelen")
for a,n,ic,cl in sorted(res, key=lambda x:-x[1]):
    print(f"{a} | {n} | {ic} | {cl}")
