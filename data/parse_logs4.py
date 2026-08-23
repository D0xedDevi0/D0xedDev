import re, collections

with open('/tmp/trading_logs.json') as f:
    txt = f.read()

parts = txt.split('- address: ')
entries = []
for p in parts[1:]:
    lines = p.splitlines()
    d = {'address': lines[0].strip()}
    for line in lines[1:]:
        ls = line.strip()
        if not ls:
            continue
        if ls.startswith('0x') and len(ls) == 66:
            # topic entry (event sig or indexed addr)
            if 'topics' not in d or not isinstance(d['topics'], list):
                d['topics'] = []
            d['topics'].append(ls)
        elif ':' in ls:
            k, v = ls.split(':', 1)
            d[k.strip()] = v.strip()
    entries.append(d)

print("TOTAL entries:", len(entries))

sig = collections.Counter()
for e in entries:
    tops = e.get('topics', [])
    t0 = tops[0] if tops else '(none)'
    sig[t0] += 1

print("\n=== TOPIC0 / EVENT SIGNATURES ===")
for s, c in sig.most_common():
    print(f"  {s}: {c}")

# topic1 = indexed actor when present
print("\n=== TOPIC1 indexed actor (non-signature) ===")
t1 = collections.Counter()
for e in entries:
    tops = e.get('topics', [])
    if len(tops) >= 2:
        t1[tops[1]] += 1
for s, c in t1.most_common(20):
    print(f"  {s}: {c}")

# block distribution
bns = [e.get('blockNumber') for e in entries]
print("\nBlock range:", min(bns), "to", max(bns))

# Recent activity: blocks in last ~2000 (time recency)
recent = [b for b in bns if int(b) >= 49957800]
print("Events in blocks >= 49957800:", len(recent))