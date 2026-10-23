#!/usr/bin/env python3
"""Avantis agent-activity scan: 6x400-block buckets, topic mix, MOI senders,
EIP-7702 delegation-template detection. JSON-RPC batched."""
import json, collections, urllib.request, sys
from concurrent.futures import ThreadPoolExecutor

RPCS = ["https://base.drpc.org", "https://base-rpc.publicnode.com", "https://mainnet.base.org"]
ADDR = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
TEMPLATE = "0x92f8ab16f6322a11d9f629baf081094c22a3a362"
MOI = "0xdf4eefe4"
HDRS = {"Content-Type": "application/json", "User-Agent": "curl/8.5.0"}

def rpc(method, params, url=None):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode()
    last = None
    for u in ([url] if url else RPCS):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, body, HDRS), timeout=60) as r:
                j = json.load(r)
            if "error" in j:
                last = RuntimeError(str(j["error"])[:200]); continue
            return j["result"]
        except Exception as e:
            last = e
    raise last

def batch(calls, chunk=40):
    """calls = [(method, params)] -> results in order"""
    out = []
    for i in range(0, len(calls), chunk):
        part = calls[i:i+chunk]
        body = json.dumps([{"jsonrpc": "2.0", "id": n, "method": m, "params": p}
                           for n, (m, p) in enumerate(part)]).encode()
        res = None
        for u in RPCS:
            try:
                with urllib.request.urlopen(urllib.request.Request(u, body, HDRS), timeout=90) as r:
                    res = json.load(r)
                break
            except Exception:
                continue
        if res is None:
            out += [None]*len(part); continue
        m = {d.get("id"): d for d in (res if isinstance(res, list) else [res])}
        out += [(m.get(n) or {}).get("result") for n in range(len(part))]
    return out

def logs(f, t):
    try:
        return rpc("eth_getLogs", [{"fromBlock": hex(f), "toBlock": hex(t), "address": ADDR}])
    except Exception:
        pass
    mid = (f+t)//2
    a = rpc("eth_getLogs", [{"fromBlock": hex(f), "toBlock": hex(mid), "address": ADDR}])
    b = rpc("eth_getLogs", [{"fromBlock": hex(mid+1), "toBlock": hex(t), "address": ADDR}])
    return (a or []) + (b or [])

tip = int(rpc("eth_blockNumber", []), 16)
print(f"tip={tip}")

buckets = []
for k in range(6):
    to_b = tip - 400*k
    from_b = to_b - 399
    lg = logs(from_b, to_b)
    tot = len(lg)
    moi = sum(1 for l in lg if (l.get("topics") or [None])[0] and l["topics"][0].startswith(MOI))
    buckets.append({"from": from_b, "to": to_b, "total": tot, "moi": moi,
                    "norm_moi": round(moi*1000/400, 1), "norm_tot": round(tot*1000/400, 1)})
    print(f"  blk {from_b}-{to_b}  total={tot} ({round(tot*1000/400,1)}/1k)  MOI={moi} ({round(moi*1000/400,1)}/1k)")

allfrom = tip - 2400
alllogs = logs(allfrom, tip) or []
print(f"\nWINDOW {allfrom}..{tip}  logs={len(alllogs)}")

tc = collections.Counter((l.get("topics") or [None])[0] for l in alllogs)
print("EVENT MIX:")
for t, c in tc.most_common(12):
    print(f"  {str(t)[:20]} {c}")

# MOI txs -> sender
moi_txs = list(dict.fromkeys(l["transactionHash"] for l in alllogs
                             if (l.get("topics") or [None])[0] and l["topics"][0].startswith(MOI)))
print(f"\nMOI distinct txs={len(moi_txs)}")
txs = batch([("eth_getTransactionByHash", [h]) for h in moi_txs])
senders = collections.Counter()
for d in txs:
    if d and d.get("from"):
        senders[d["from"].lower()] += 1
print(f"MOI unique senders={len(senders)}")
uniq = list(senders)
codes = batch([("eth_getCode", [a, "latest"]) for a in uniq])
delegates = []
smart = []
for a, c in zip(uniq, codes):
    c = c or "0x"
    if c.startswith("0xef0100"):
        delegates.append((a, c[8:48], senders[a]))
    elif c != "0x":
        smart.append((a, len(c)//2 - 1, senders[a]))
print(f"EIP-7702 delegates in-window: {len(delegates)}")
for a, tpl, n in delegates:
    tag = "AVANTIS-TEMPLATE" if tpl.lower() == TEMPLATE else "other-template"
    print(f"  {a} txs={n} template=0x{tpl.lower()} {tag}")
print(f"other CONTRACT senders: {len(smart)}")
for a, sz, n in sorted(smart, key=lambda x: -x[2])[:10]:
    print(f"  {a} txs={n} codesize={sz}")
print("\nTOP MOI SENDERS:")
for a, n in senders.most_common(12):
    tag = "DELEGATE" if any(a == d[0] for d in delegates) else ("CONTRACT" if any(a == s[0] for s in smart) else "eoa")
    print(f"  {a} x{n} {tag}")

json.dump({"tip": tip, "buckets": buckets,
           "senders": dict(senders), "delegates": delegates, "contracts": smart},
          open("/opt/data/D0XEDDEV/data/av_scan_run_14.json", "w"), indent=1)
