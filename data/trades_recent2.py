import json, sys
from collections import Counter
path = sys.argv[1]
with open(path) as f:
    d = json.load(f)
TRADE = '0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3'
trades = [e for e in d if e.get('topics',[])[0] == TRADE]
# sort by blockNumber
trades.sort(key=lambda e: int(e['blockNumber'],16))
maxblk = max(int(t['blockNumber'],16) for t in trades)
minblk = min(int(t['blockNumber'],16) for t in trades)
print('total trade logs:', len(trades), 'blocks', hex(minblk), '->', hex(maxblk), 'range', maxblk-minblk)
# recent 2000 blocks
RECENT = 2000
recent = [t for t in trades if int(t['blockNumber'],16) >= maxblk-RECENT]
print('trade logs in last', RECENT, 'blocks:', len(recent))
# Count by address in topics[1] (trader)
addr = Counter()
recent_events = []
for t in recent:
    a = t['topics'][1][-40:] if len(t['topics'])>1 else 'none'
    addr[a] += 1
    recent_events.append((int(t['blockNumber'],16), a))
print('UNIQUE TRADER ADDRS (recent', RECENT,'blocks):', len(addr))
print('TOP:', addr.most_common(15))
# Last 30 events
print('LAST 30:')
for b,a in recent_events[-30:]:
    print(' blk',b,'addr',a)