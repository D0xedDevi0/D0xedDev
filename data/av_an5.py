import json, collections, subprocess
d = json.load(open('/tmp/av_logs_cur.json'))
target = '0x74b2cb121fc5b057dd66b582dfc263153263104b'
txs = []
for l in d:
    if any(len(t) == 66 and ('0x' + t[-40:]) == target for t in l['topics'][1:]):
        txs.append(l['transactionHash'])
txs = list(dict.fromkeys(txs))
print("txs touching target:", len(txs))
senders = collections.Counter()
for h in txs[:20]:
    r = subprocess.run(["cast", "tx", h, "--json", "-r", "https://mainnet.base.org"],
                       capture_output=True, text=True, timeout=45)
    if r.returncode == 0:
        j = json.loads(r.stdout)
        senders[j.get('from')] += 1
for a, c in senders.most_common():
    print("  ", a, c)
