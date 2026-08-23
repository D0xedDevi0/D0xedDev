import re, subprocess, json
from collections import Counter
logs = open('/opt/data/D0XEDDEV/data/avs_logs.json').read()
blocks = logs.strip().split('- address:')
traders = []
for b in blocks:
    if 'df4eefe4' not in b: continue
    # trader is the topic line right after the event-sig topic line
    m = re.search(r'0xdf4eefe4[0-9a-f]*\n\s+0x000000000000000000000000([0-9a-f]{40})', b)
    if m:
        traders.append('0x'+m.group(1))
    else:
        m2 = re.search(r'0x000000000000000000000000([0-9a-f]{40})\n', b)
        if m2: traders.append('0x'+m2.group(1))
print("total trades:", len(traders))
c = Counter(traders)
print("unique senders:", len(c))
for a,n in c.most_common(15):
    try:
        code = subprocess.run(['cast','code',a,'-r','https://mainnet.base.org'],capture_output=True,text=True,timeout=25).stdout.strip()
        typ = 'CONTRACT' if len(code)>2 else 'EOA'
    except Exception as e:
        typ='?'
    print(f"{n:3d}  {a}  {typ}")
