import json, collections, subprocess

logs = json.load(open('/opt/data/D0XEDDEV/data/av_logs.json'))
print("logs:", len(logs))
txs = collections.Counter(l['transactionHash'] for l in logs)
print("unique txs:", len(txs))
topics = collections.Counter(l['topics'][0] for l in logs if l['topics'])
for t, c in topics.most_common(10):
    print(" ", c, t)

hashes = list(txs.keys())
senders = collections.Counter()
for h in hashes[:120]:
    try:
        out = subprocess.run(["cast", "tx", h, "from", "-r", "https://mainnet.base.org"],
                             capture_output=True, text=True, timeout=25).stdout.strip()
    except Exception:
        out = ""
    if out:
        senders[out.lower()] += 1
print("senders sampled:", sum(senders.values()), "unique:", len(senders))
for s, c in senders.most_common(40):
    print(" ", c, s)
json.dump(senders.most_common(60), open('/opt/data/D0XEDDEV/data/av_senders.json', 'w'))
