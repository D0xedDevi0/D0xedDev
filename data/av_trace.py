import json, subprocess, collections
RPC = "https://mainnet.base.org"
logs = json.load(open('/tmp/av.json'))
if isinstance(logs, dict):
    logs = logs.get('logs', logs.get('result', []))
txs = list(dict.fromkeys(e.get('transactionHash') for e in logs if e.get('transactionHash')))
print("unique txs:", len(txs))
sample = txs[:40]
senders = collections.Counter()
for th in sample:
    try:
        r = subprocess.run(["cast", "tx", th, "--json", "-r", RPC], capture_output=True, text=True, timeout=20)
        d = json.loads(r.stdout)
        senders[d.get('from')] += 1
    except Exception:
        pass
print("TOP senders from 40-tx sample:")
for a, c in senders.most_common(15):
    r = subprocess.run(["cast", "code", a, "-r", RPC], capture_output=True, text=True, timeout=20)
    code = r.stdout.strip()
    codesz = 0
    if code and not code.startswith("0x0") and 'error' not in code:
        codesz = (len(code) - 2) // 2
    print(f"  {a} txs={c} codesize={codesz}")