import json, sys
path = sys.argv[1]
with open(path) as f:
    d = json.load(f)
TRADE = '0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3'
# collect trade logs with block numbers
trades = [e for e in d if e.get('topics',[])[0] == TRADE]
trades.sort(key=lambda e: int(e['block_number'],16))
print('total trade logs:', len(trades))
print('first block:', trades[0]['block_number'], 'last block:', trades[-1]['block_number'])
# recent window: last 2000 blocks
# deduce timestamp-ish from last
last_blk = int(trades[-1]['block_number'],16)
recent = [t for t in trades if int(t['block_number'],16) >= last_blk-2000]
print('trade logs in last 2000 blocks:', len(recent))
# Print unique sender addresses by decoding tx sender via block explorer - instead print transaction hashes and block numbers of recent
for t in recent[:30]:
    print('blk', int(t['block_number'],16), 'tx', t.get('transaction_hash'), 'data[:20]', t.get('data','')[:20])
