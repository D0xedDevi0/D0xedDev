#!/usr/bin/env python3
import json, subprocess, os

RPC = "https://mainnet.base.org"
logs = json.load(open('/opt/data/D0XEDDEV/data/av_logs.json'))
txb = {}
for l in logs:
    th = l.get('transactionHash','')
    bn = int(l.get('blockNumber','0x0'),16)
    if th and (th not in txb or bn>txb[th]):
        txb[th]=bn
recent = sorted(txb.items(), key=lambda x:-x[1])[:90]
print("latest block:", recent[0][1], "n txs scanned:", len(recent))

out = []
for th,_ in recent:
    try:
        r = subprocess.run(["cast","tx",th,"-r",RPC,"--json"],
                           capture_output=True,text=True,timeout=30)
        d = json.loads(r.stdout)
        out.append((th, d.get('from',''), int(d.get('value','0x0'),16)))
    except Exception as e:
        out.append((th,'ERR',0))
open('/opt/data/D0XEDDEV/data/recent_senders.json','w').write(json.dumps(out))

# count by sender
from collections import Counter
c = Counter(x[1] for x in out if x[1] not in ('ERR',''))
print("distinct senders:", len(c))
for addr,n in c.most_common(15):
    print(f"{n:3d}  {addr}")
