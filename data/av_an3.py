import json, collections, subprocess
d = json.load(open('/tmp/av_logs_cur.json'))
print("logs:", len(d))
txs = []
seen = set()
for l in d:
    h = l['transactionHash']
    if h not in seen:
        seen.add(h); txs.append(h)
print("uniq txs:", len(txs))
addrs = collections.Counter()
for l in d:
    for t in l['topics'][1:]:
        if len(t) == 66:
            addrs['0x' + t[-40:]] += 1
print("top indexed addrs:")
for a, c in addrs.most_common(12):
    print("   ", a, c)
senders = collections.Counter()
for h in txs[:45]:
    try:
        tx = subprocess.run(["cast", "tx", h, "--json", "-r", "https://mainnet.base.org"],
                            capture_output=True, text=True, timeout=45)
        if tx.returncode != 0:
            continue
        j = json.loads(tx.stdout)
        senders[j.get('from')] += 1
    except Exception:
        pass
print("senders (uniq):", len(senders))
for a, c in senders.most_common(15):
    print("   ", a, c)
json.dump(list(senders.keys()), open('/tmp/senders.json', 'w'))
