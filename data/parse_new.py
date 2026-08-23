import json
from collections import Counter
logs=json.load(open('/opt/data/D0XEDDEV/data/logs.json'))
TRADE='0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3'
HEAD=50150838
tr=[l for l in logs if l.get('topics',[''])[0]==TRADE]
for win,name in [(200,'~7min'),(500,'~17min'),(1000,'~33min')]:
    ws=[l for l in tr if HEAD-int(l['blockNumber'],16)<=win]
    traders=Counter(l.get('topics',[''])[1] for l in ws)
    print(f'--- last {name} ({win} blocks): {len(ws)} trades, {len(traders)} traders')
    for a,c in traders.most_common(4): print('   ', a[26:], c)
