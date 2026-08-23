import re, collections

with open('/tmp/trading_logs.json') as f:
    txt = f.read()

parts = txt.split('- address: ')
entries = []
for p in parts[1:]:
    d = {'address': p.splitlines()[0].strip()}
    for line in p.splitlines()[1:]:
        if ':' in line:
            k, v = line.strip().split(':', 1)
            d[k.strip()] = v.strip()
    entries.append(d)

# Print first few raw entries fully
print("=== SAMPLE RAW ENTRIES ===")
for e in entries[:3]:
    print(e)
    print("---")

# Event signature topics_0
sig = collections.Counter()
for e in entries:
    sig[e.get('topics_0','(none)')] += 1
print("\n=== EVENT SIGNATURES (topics_0) ===")
for s, c in sig.most_common():
    print(f"  {s}: {c}")

# Also count topics_1 (indexed addr often = trader)
t1 = collections.Counter()
for e in entries:
    if e.get('topics_1'):
        t1[e['topics_1']] += 1
print("\n=== TOPICS_1 (often indexed sender/trader) ===")
for s, c in t1.most_common(15):
    print(f"  {s}: {c}")