#!/usr/bin/env python3
import json, subprocess, collections, sys

RPC = "https://mainnet.base.org"
TRADING = "0x44914408af82bC9983bbb330e3578E1105e11d4e"


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True)


for _ in range(6):
    o = sh(f"cast block-number --rpc-url {RPC}").stdout.strip()
    if o.isdigit():
        tip = int(o)
        break
    import time as _t; _t.sleep(3)
else:
    print("RPC block-number unavailable after retries"); sys.exit(1)
frm = tip - 1500
print(f"tip={tip} window {frm}..{tip}")
r = sh(f"cast logs --from-block {frm} --to-block {tip} --address {TRADING} --rpc-url {RPC} --json")
try:
    logs = json.loads(r.stdout)
except Exception as e:
    print("log fetch/parse fail", e, r.stderr[:300])
    logs = []
print("logs:", len(logs))
txs = collections.Counter()
t0 = collections.Counter()
for l in logs:
    txs[l["transactionHash"]] += 1
    t0[l["topics"][0]] += 1
print("distinct txs:", len(txs))
for k, v in t0.most_common(8):
    print("  topic", k[:12], v)

senders = {}
for txh in list(txs.keys()):
    r = sh(f"cast tx {txh} --rpc-url {RPC} --json")
    try:
        d = json.loads(r.stdout)
        senders[d["from"].lower()] = senders.get(d["from"].lower(), 0) + 1
    except Exception:
        pass
print("distinct senders resolved:", len(senders))
contract_like = []
for a, n in senders.items():
    code = sh(f"cast code {a} --rpc-url {RPC}").stdout.strip()
    if code and code != "0x":
        contract_like.append((a, n, code[:20]))
print("contract-code senders:", len(contract_like))
for c in contract_like:
    print("   ", c)
