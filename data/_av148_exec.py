#!/usr/bin/env python3
"""Map trader(topic1) -> executer(tx.from) over the last N blocks at the Veranta router."""
import json, subprocess, collections, sys
from concurrent.futures import ThreadPoolExecutor

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
SPAN = int(sys.argv[1]) if len(sys.argv) > 1 else 1800


def rpc(m, p, tries=3):
    for _ in range(tries):
        r = subprocess.run(["curl", "-s", "--max-time", "40", "-H", "Content-Type: application/json",
                            "-A", "Mozilla/5.0", "-X", "POST", "--data-binary",
                            json.dumps({"jsonrpc": "2.0", "id": 1, "method": m, "params": p}), RPC],
                           capture_output=True, text=True)
        try:
            d = json.loads(r.stdout)
            if isinstance(d, dict) and "result" in d:
                return d["result"]
        except Exception:
            pass
    return None


tip = int(rpc("eth_blockNumber", []), 16)
frm = tip - SPAN
logs = []
f = frm
while f <= tip:
    t = min(f + 800, tip)
    res = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t)}])
    if isinstance(res, list):
        logs += res
    f = t + 1
print("window", frm, tip, "logs", len(logs))

hashes = list({e["transactionHash"] for e in logs if isinstance(e, dict)})
print("uniq txs", len(hashes))


def gettx(h):
    r = rpc("eth_getTransactionByHash", [h], tries=2)
    return (h, r if isinstance(r, dict) else None)


txfrom = {}
with ThreadPoolExecutor(max_workers=12) as ex:
    for h, tx in ex.map(gettx, hashes):
        if tx and tx.get("from"):
            txfrom[h] = tx["from"].lower()

tr = collections.defaultdict(collections.Counter)
for e in logs:
    if not isinstance(e, dict):
        continue
    t1 = (e.get("topics") or [None, None])
    if len(t1) < 2 or not t1[1]:
        continue
    a = "0x" + t1[1][-40:]
    s = txfrom.get(e.get("transactionHash"))
    if s:
        tr[a][s] += 1

print("traders active:", len(tr))
# executers that serve >1 trader
ex_multi = collections.defaultdict(set)
for a, c in tr.items():
    for s in c:
        ex_multi[s].add(a)
print("=== executers serving >=3 distinct traders ===")
for s, aset in sorted(ex_multi.items(), key=lambda x: -len(x[1])):
    if len(aset) >= 3:
        print(f"  {s} -> {len(aset)} traders  {sorted(aset)[:6]}")

print("=== top traders and their executer count ===")
for a, c in sorted(tr.items(), key=lambda x: -sum(x[1].values()))[:25]:
    print(f"  {a} n={sum(c.values()):>4} execs={len(c)} top={c.most_common(2)}")
