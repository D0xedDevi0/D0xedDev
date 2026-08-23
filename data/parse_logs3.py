import re, collections

with open('/tmp/trading_logs.json') as f:
    txt = f.read()

# Split entries
parts = txt.split('- address: ')
entries = []
for p in parts[1:]:
    lines = p.splitlines()
    d = {'address': lines[0].strip()}
    i = 1
    while i < len(lines):
        line = lines[i].strip()
        if line in ('topics:', '=', '[', ']', ''):
            i += 1
            continue
        if line.startswith('- topics_') or line.startswith('    - topics_'):
            # topic value after:
            m = re.search(r'topics_\d+: 0x[0-9a-fA-Fx]+', line)
            if m:
                k, v = m.group(0).split(':')
                d['topic'+k.split('_')[1]] = v.strip()
        elif ':' in line and not line.startswith('-'):
            k, v = line.split(':', 1)
            d[k.strip()] = v.strip()
        i += 1
    entries.append(d)

# Now count topics/event signatures
print("TOTAL entries:", len(entries))
sig = collections.Counter()
for e in entries:
    t = e.get('topic0') or e.get('topics0') or '(none)'
    sig[t] += 1

print("\n=== TOPIC0 (event signatures) ===")
for s, c in sig.most_common(20):
    print(f"  {s}: {c}")

# trader address: topics may have it; but also the first 12 (or 20) bytes of data
print("\n=== DISTINCT TOPIC1 (indexed actor) ===")
t1 = collections.Counter()
for e in entries:
    v = e.get('topic1')
    if v:
        t1[v] += 1
for s, c in t1.most_common(15):
    print(f"  {s}: {c}")