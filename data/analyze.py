import json, subprocess
logs = open('/opt/data/D0XEDDEV/data/avs_logs.json').read()
# parse blocks of logs
import re
blocks = logs.strip().split('- address:')
recs = []
for b in blocks:
    if 'df4eefe4' not in b: continue
    trader = None
    m = re.search(r'0x000000000000000000000000([0-9a-f]{40})', b)
    if m: trader = '0x'+m.group(1)
    data = None
    dm = re.search(r'data: (0x[0-9a-f]+)', b)
    if dm: data = dm.group(1)
    bh = re.search(r'blockNumber: (\d+)', b)
    recs.append((trader, data, int(bh.group(1)) if bh else 0))
print("total trades:", len(recs))
from collections import Counter
c = Counter(r[0] for r in recs)
print("senders:", len(c))
print(c.most_common(15))

# check code presence of top senders
def has_code(addr):
    try:
        out = subprocess.run(['cast','code',addr,'-r','https://mainnet.base.org'],capture_output=True,text=True,timeout=30)
        code = out.stdout.strip()
        return len(code) > 2
    except Exception as e:
        return '?'
for addr,_ in c.most_common(12):
    print(addr, "contract" if has_code(addr) else "EOA")
