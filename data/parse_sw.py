import json
from collections import Counter
d = json.load(open('/opt/data/D0XEDDEV/data/av_watch_sw.json'))
print('total logs:', len(d))
trade_topic = 'df4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3'
traders = Counter()
sigs = Counter()
bn_min = 99999999999
bn_max = 0
for L in d:
    tps = L.get('topics', [])
    bn = int(L.get('blockNumber','0x0'),16)
    if bn < bn_min: bn_min = bn
    if bn > bn_max: bn_max = bn
    if len(tps)>=2 and tps[0][2:] == trade_topic:
        addr = '0x' + tps[1][-40:]
        traders[addr] += 1
    if len(tps)>=1:
        sigs[tps[0][2:10]] += 1
print('block span:', bn_min, '-', bn_max, '=', bn_max-bn_min)
print('trade events:', sum(traders.values( )), ' unique traders:', len(traders))
print('\n-- top traders --')
for a, c in traders.most_common(20):
    print(f'{c:4d} {a}')
print('\n-- top sigs --')
for s, c in sigs.most_common(8):
    print(s, c)
known = {'0x0915deb3ad5b7ca1c7e8b4d4074463a82eac3421','0x74b2cb121fc5b057dd66b582dfc263153263104b'}
present = [a for a in known if a in traders]
print('\nknown-recurring wallets present:', sorted(present))