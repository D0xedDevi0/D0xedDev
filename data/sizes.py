import re
from collections import defaultdict
logs = open('/opt/data/D0XEDDEV/data/avs_logs.json').read()
blocks = logs.strip().split('- address:')
# data: field is hex. Trader topic + data. Parse size field
# data format for this event: many 32-byte words. Position size likely one of them.
rows=[]
for b in blocks:
    if 'df4eefe4' not in b: continue
    m=re.search(r'0x000000000000000000000000([0-9a-f]{40})\n', b)
    if not m: continue
    trader='0x'+m.group(1)
    dm=re.search(r'data: (0x[0-9a-f]+)', b)
    data=dm.group(1) if dm else ''
    words=[data[i:i+64] for i in range(2, len(data), 64)] if data.startswith('0x') else []
    rows.append((trader, words))
# Print word 7,8 (index values) which look like sizes: earlier saw values like e4e1c000 (large), 1d1a94a2
print("first row words:")
for i,w in enumerate(rows[0][1]):
    try: v=int(w,16)
    except: v=None
    if v and v>1e12: print(f"  w{i}: {v:,} (0x{w})")
# For each trader, sum potential size words
size_tot=defaultdict(int)
for trader,words in rows:
    for i in (6,7,8,9,10):
        if i<len(words):
            v=int(words[i],16)
            if v>1e15: size_tot[trader]+=v
print("\nTop by size-word sum (>1e15):")
for a,s in sorted(size_tot.items(), key=lambda x:-x[1])[:10]:
    print(f"  {a}: {s/1e18:.4f} *1e18 units")
