import json

with open('/tmp/pos_all.json') as f:
    data = json.load(f)

print("TOTAL positions:", len(data))

# Positions by trader
from collections import Counter
traders = Counter()
for p in data:
    t = p.get('trader')
    traders[t] += 1

print("\nTOP TRADERS by position count:")
for t, c in traders.most_common(15):
    print(f"  {t}: {c}")

# Find our target
TARGET = '0x2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb'.lower()
print("\nTARGET wallet positions:")
found = 0
for p in data:
    if p.get('trader','').lower() == TARGET:
        found += 1
        # collateral in wei, leverage 1e10 base
        coll = int(p.get('collateral','0')) / 1e18
        lev = int(p.get('leverage','0')) / 1e10
        print(f"  pair={p.get('pairIndex')} idx={p.get('index')} buy={p.get('buy')} collateral={coll:.2f} USDC lev={lev:.1f}x openPrice={p.get('openPrice')}")
print("total target positions:", found)