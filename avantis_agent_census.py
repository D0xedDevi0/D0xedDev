#!/usr/bin/env python3
"""Avantis/Veranta agent-rail census — BOTH metrics, explicitly labelled.

Two DIFFERENT series exist; never conflate them (see watch-log correction note):
  * TRADER census  = topics[1] of router logs, code-resolved. Delegated (7702)
    traders appear here; this is the series runs #90+ track ("fleetA share").
  * SENDER census  = tx.from of the router txs = the RELAYER EOAs that broadcast
    for those traders. Almost all EOA by construction.

Usage: python3 avantis_agent_census.py [windows] [--json]
RPC override: AVANTIS_RPC env var.
"""
import json
import os
import sys
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

RPC = os.environ.get("AVANTIS_RPC", "https://base-rpc.publicnode.com")
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WINDOW = 1800
FLEET_A = "0x5af42746a8af42d8a4708df238c53f1f71abf0e0"
_id = [0]


def rpc(method, params, tries=4):
    for _ in range(tries):
        _id[0] += 1
        body = json.dumps({"jsonrpc": "2.0", "id": _id[0], "method": method, "params": params}).encode()
        req = urllib.request.Request(RPC, data=body, headers={
            "Content-Type": "application/json",
            "User-Agent": "cast/0.2 (python-census)",
            "Accept": "application/json",
        })
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                d = json.loads(r.read())
            if "result" in d:
                return d["result"]
            err = str(d.get("error"))
            if "rate" in err.lower() or "limit" in err.lower():
                continue
            return None
        except Exception:
            continue
    return None


def classify(a, cache, bn_hex):
    c = cache.get(a)
    if c is None:
        c = rpc("eth_getCode", [a, bn_hex]) or "0x"
        cache[a] = c
    if c in ("0x", "", None):
        return "EOA", None
    if c.startswith("0xef0100") and len(c) >= 48:
        return "7702", "0x" + c[8:48].lower()
    return "CONTRACT", c[:12]


def main():
    nw = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 4
    bn = int(rpc("eth_blockNumber", []), 16)
    bn_hex = hex(bn)
    print("BN %d | router %s | %d windows x %d blk (~1h)" % (bn, ROUTER, nw, WINDOW))
    cache = {}

    wins = []
    for i in range(nw):
        to_b = bn - i * WINDOW
        from_b = to_b - WINDOW
        logs = rpc("eth_getLogs", [{"fromBlock": hex(from_b), "toBlock": hex(to_b),
                                    "address": ROUTER}]) or []
        wins.append({"i": i, "from": from_b, "to": to_b, "logs": logs})

    # ---- TRADER census (topics[1]) ----
    print("\n=== TRADER census (topics[1], code-resolved; share = delegation impl) ===")
    print("%-24s %6s %7s %8s %9s %9s" % ("window", "logs", "w/top1", "traders", "implA", "implA%"))
    for w in wins:
        t1 = [l["topics"][1] for l in w["logs"] if len(l.get("topics", [])) > 1]
        addrs = ["0x" + t[-40:].lower() for t in t1]
        uniq = sorted(set(addrs))
        with ThreadPoolExecutor(max_workers=16) as ex:
            list(ex.map(lambda a: classify(a, cache, bn_hex), uniq))
        cnt = Counter(addrs)
        fa = sum(v for a, v in cnt.items() if classify(a, cache, bn_hex)[1] == FLEET_A)
        w["trader_cnt"] = cnt
        w["trader_total"] = len(addrs)
        print("%-24s %6d %7d %8d %9d %8.1f%%" % (
            "%d..%d" % (w["from"], w["to"]), len(w["logs"]), len(t1), len(uniq), fa,
            100.0 * fa / len(addrs) if addrs else 0))

    # latest window detail
    w = wins[0]
    cnt = w["trader_cnt"]
    print("\ntop traders in newest window:")
    for a, v in cnt.most_common(14):
        k, impl = classify(a, cache, bn_hex)
        print("  %-42s %4d  %-9s %s" % (a, v, k, impl or ""))

    # impl aggregation across ALL windows
    agg = Counter()
    for w in wins:
        for a, v in w["trader_cnt"].items():
            k, impl = classify(a, cache, bn_hex)
            agg[impl if k == "7702" else ("EOA" if k == "EOA" else "CONTRACT:" + str(impl))] += v
    tot = sum(agg.values())
    print("\n=== 4-window aggregate by class (trader metric, %d events) ===" % tot)
    for k, v in agg.most_common(12):
        print("  %-46s %5d  %.1f%%" % (k, v, 100.0 * v / tot if tot else 0))

    # ---- SENDER census (relayers) ----
    print("\n=== SENDER census (tx.from = relayer EOAs) ===")
    txs = {}
    for w in wins:
        w["hashes"] = list({l["transactionHash"] for l in w["logs"]})
        for h in w["hashes"]:
            txs[h] = None

    def get_tx(h):
        t = rpc("eth_getTransactionByHash", [h])
        return h, (t or {}).get("from")

    with ThreadPoolExecutor(max_workers=16) as ex:
        for h, frm in ex.map(get_tx, list(txs.keys())):
            txs[h] = frm
    for w in wins:
        sc = Counter(txs[h] for h in w["hashes"] if txs.get(h))
        uniq = list(sc)
        with ThreadPoolExecutor(max_workers=16) as ex:
            list(ex.map(lambda a: classify(a, cache, bn_hex), uniq))
        cls_c = Counter()
        for a, v in sc.items():
            cls_c[classify(a, cache, bn_hex)[0]] += v
        print("  %d..%d  txs=%d  senders=%d  %s" % (
            w["from"], w["to"], sum(sc.values()), len(sc), dict(cls_c)))

    # impls with no code at this block (trigger c) — strict 46-char designators only
    impls = {classify(a, cache, bn_hex)[1] for a in list(cache)}
    impls = {i for i in impls if i and len(i) == 42}
    nod = []
    for im in sorted(impls):
        if (cache.get(im) or rpc("eth_getCode", [im, bn_hex]) or "0x") in ("0x", "", None):
            nod.append(im)
    print("\n7702 impls seen: %d | impls WITHOUT code: %s" % (len(impls), nod or "none"))
    print("impls: %s" % ", ".join(sorted(impls)))

    if "--json" in sys.argv:
        print("\nJSON " + json.dumps({"bn": bn, "agg": dict(agg), "impls_no_code": nod}))


if __name__ == "__main__":
    main()
