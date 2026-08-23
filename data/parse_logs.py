import json
logs=json.load(open('/opt/data/D0XEDDEV/data/logs.json'))
print('num logs:', len(logs))
from collections import Counter
sig=Counter(l.get('topics',[''])[0] for l in logs)
for s,c in sig.most_common(8): print(c, s[:24])
blocks=[int(l['blockNumber'],16) for l in logs]
print('block range:', min(blocks) if blocks else '-', '->', max(blocks) if blocks else '-')
for l in logs[:5]: print(' ', l['blockNumber'], l['transactionHash'])
