import json, subprocess
from collections import Counter
rpc='https://mainnet.base.org'
d=json.load(open('/opt/data/D0XEDDEV/data/trades.json'))
TRADE='0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3'
trades=[e for e in d if e.get('topics',[])[0]==TRADE]
maxblk=max(int(t['blockNumber'],16) for t in trades)
trades=[t for t in trades if int(t['blockNumber'],16)>=maxblk-2000]
addr=Counter(t['topics'][1][-40:] if len(t['topics'])>1 else 'none' for t in trades)
print('UNIQUE SENDERS:',len(addr))
def lookup(a):
    code=subprocess.check_output(['cast','code','0x'+a,'-r',rpc]).decode().strip()
    if code.startswith('0xef0100'): return 'EIP7702-ACCOUNT'
    if len(code)>2: return 'CONTRACT'
    return 'EOA'
for a,c in addr.most_common():
    print(f'{c:4d}  {a}  {lookup(a)}')