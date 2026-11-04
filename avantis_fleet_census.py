#!/usr/bin/env python3
"""Avantis/Veranta agent-rail fleet census.

Splits the last N*WINDOW blocks into 1h windows, pulls all logs on the Avantis
Trading router, resolves each unique tx SENDER, and classifies it:
  - EOA            (eth_getCode == 0x)
  - 7702 fleet     (code == 0xef0100<impl>, i.e. EIP-7702 delegation designator)
Groups 7702 senders by impl and reports share of rail txs per window.

Usage: python3 avantis_fleet_census.py [windows] [--json]
RPC override: AVANTIS_RPC env var.
"""
import json
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

RPC = os.environ.get("AVANTIS_RPC", "https://base-rpc.publicnode.com")
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WINDOW = 1800
_id = [0]


def rpc(method, params, tries=3):
    for a in range(tries):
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


def main():
    nw = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 4
    bn = int(rpc("eth_blockNumber", []), 16)
    print("BN %d | router %s | windows %d x %d blk (~1h each)" % (bn, ROUTER[:10], nw, WINDOW))

    wins = []
    for i in range(nw):
        to_b = bn - i * WINDOW
        from_b = to_b - WINDOW
        logs = rpc("eth_getLogs", [{
            "fromBlock": hex(from_b), "toBlock": hex(to_b), "address": ROUTER,
        }]) or []
        wins.append({"i": i, "from": from_b, "to": to_b, "logs": logs})

    # unique tx hashes per window + global sender cache
    txs = {}
    for w in wins:
        hs = list({l["transactionHash"] for l in w["logs"]})
        w["hashes"] = hs
        for h in hs:
            txs[h] = None

    allh = list(txs.keys())
    print("unique txs across windows: %d" % len(allh))

    def get_tx(h):
        t = rpc("eth_getTransactionByHash", [h])
        return h, (t or {}).get("from")

    with ThreadPoolExecutor(max_workers=16) as ex:
        for h, frm in ex.map(get_tx, allh):
            txs[h] = frm

    senders = sorted({v for v in txs.values() if v})
    code_cache = {}

    def get_code(a):
        return a, rpc("eth_getCode", [a, hex(bn)]) or "0x"

    with ThreadPoolExecutor(max_workers=16) as ex:
        for a, c in ex.map(get_code, senders):
            code_cache[a] = c

    def cls(a):
        c = code_cache.get(a, "0x")
        if c in ("0x", "", None):
            return ("EOA", None)
        if c.startswith("0xef0100") and len(c) >= 48:
            return ("7702", "0x" + c[8:48].lower())
        return ("CONTRACT", c[:12])

    print("\n%-22s %6s %8s %8s %8s %8s" % ("window", "blk", "logs", "txs", "fleetA", "fleetA%"))
    fleetA = "0x5af42746a8af42d8a4708df238c53f1f71abf0e0"
    out_windows = []
    for w in wins:
        cnt = {}
        for h in w["hashes"]:
            f = txs.get(h)
            if f:
                cnt[f] = cnt.get(f, 0) + 1
        tot = sum(cnt.values())
        fa = cnt.get(fleetA, 0)
        eoa = sum(v for a, v in cnt.items() if cls(a)[0] == "EOA")
        print("%-22s %6d %8d %8d %8d %7.1f%%  eoa %.1f%%" % (
            "%s..%s" % (w["from"], w["to"]), w["to"], len(w["logs"]), tot, fa,
            100.0 * fa / tot if tot else 0, 100.0 * eoa / tot if tot else 0))
        out_windows.append({"from": w["from"], "to": w["to"], "logs": len(w["logs"]),
                            "txs": tot, "fleetA": fa, "eoa": eoa, "senders": cnt})

    # fleet detail on newest window
    newest = out_windows[0]["senders"]
    print("\nnewest-window senders (%d):" % len(newest))
    for a, v in sorted(newest.items(), key=lambda x: -x[1]):
        k, impl = cls(a)
        print("  %-42s %4d  %s %s" % (a, v, k, impl or ""))

    # impls with no code (trigger c)
    impls = {cls(a)[1] for a in senders if cls(a)[0] == "7702"}
    nod = []
    for im in sorted(x for x in impls if x):
        if (code_cache.get(im) or rpc("eth_getCode", [im, "latest"]) or "0x") in ("0x", "", None):
            nod.append(im)
    print("\n7702 impls seen: %d | impls WITHOUT code: %s" % (len([x for x in impls if x]), nod or "none"))

    if "--json" in sys.argv:
        print("\nJSON " + json.dumps({"bn": bn, "windows": out_windows, "impls_no_code": nod}))


if __name__ == "__main__":
    main()
