#!/usr/bin/env python3
import json
from collections import Counter
data = json.load(open('/tmp/avl_logs.json','r'))
logs = data if isinstance(data,list) else data.get('result',[])
maxb = max(int(l.get('blockNumber','0x0'),16) for l in logs)
TRADE='0xdf4eefe4'
# exam: recent 3600 blocks (~2h at 2s), 5400 (~3h)
def window(blocks):
    cutoff = maxb - blocks
    sel=[l for l in logs if int(l.get('blockNumber','0x0'),16)>=cutoff]
    txs=set(l.get('transactionHash') for l in sel)
    trades=sum(1 for l in sel if (l.get('topics') or [''])[0].startswith('0xdf4eefe4'))
    return len(sel), len(txs), trades
for b in (1800,3600,5400,9000):
    e,t,tr=window(b)
    print(f"last ~{b} blocks: {e} logs, {t} unique tx, {tr} trade events")
