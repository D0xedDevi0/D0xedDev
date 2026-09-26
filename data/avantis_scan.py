#!/usr/bin/env python3
"""Scan recent Base blocks for txs hitting the Avantis Trading contract.
Classifies senders EOA vs contract, reports method mix. Cheap + parallel."""
import json, urllib.request, sys
from concurrent.futures import ThreadPoolExecutor

RPC = "https://mainnet.base.org"
TARGET = "0x44914408af82bc9983bbb330e3578e1105e11d4e".lower()
LOOKBACK = 400  # ~13 min on Base (2s blocks)

HDRS = {"Content-Type": "application/json", "User-Agent": "curl/8.5.0"}

def call(method, params, rpc=None):
    body = json.dumps({"jsonrpc":"2.0","id":1,"method":method,"params":params}).encode()
    last = None
    for url in ([rpc] if rpc else [RPC, "https://base-rpc.publicnode.com"]):
        try:
            req = urllib.request.Request(url, body, HDRS)
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r).get("result")
        except Exception as e:
            last = e
    raise last

def block(n):
    try:
        return call("eth_getBlockByNumber", [hex(n), True])
    except Exception:
        return None

tip = int(call("eth_blockNumber", []), 16)
rng = list(range(tip - LOOKBACK, tip + 1))
with ThreadPoolExecutor(max_workers=16) as ex:
    blocks = list(ex.map(block, rng))

senders = {}
methods = {}
total = 0
for b in blocks:
    if not b:
        continue
    for tx in (b.get("transactions") or []):
        to = (tx.get("to") or "").lower()
        if to != TARGET:
            continue
        total += 1
        f = (tx.get("from") or "").lower()
        senders[f] = senders.get(f, 0) + 1
        sel = (tx.get("input") or "0x")[:10]
        methods[sel] = methods.get(sel, 0) + 1

uniq = list(senders)
with ThreadPoolExecutor(max_workers=16) as ex:
    codes = list(ex.map(lambda a: call("eth_getCode", [a, "latest"]), uniq))

contract_senders = [a for a, c in zip(uniq, codes) if c and c != "0x"]
print(f"tip_block={tip} window={tip-LOOKBACK}..{tip} (~{LOOKBACK*2/60:.0f} min)")
print(f"avantis_txs={total} distinct_senders={len(uniq)} contract_senders={len(contract_senders)}")
print("top senders (count):")
for a, c in sorted(senders.items(), key=lambda x: -x[1])[:12]:
    kind = "CONTRACT" if a in contract_senders else "eoa"
    print(f"  {a} x{c} {kind}")
print("method mix:")
for s, c in sorted(methods.items(), key=lambda x: -x[1])[:10]:
    print(f"  {s} x{c}")
if contract_senders:
    print("CONTRACT WALLETS:", contract_senders)
