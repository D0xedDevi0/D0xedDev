#!/usr/bin/env python3
"""run#137 helper: for the chunky non-dust traders of the newest hours, resolve the
EXECUTOR (tx.from) of each open. A trader wallet with nonce~0 sending nothing itself,
whose opens are all broadcast by one delegate address, is an agent/fund-managed book."""
import json, subprocess, collections, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
FOCUS = ["0x66d5d2ef1a9855ecb7817732d87b5f230fc0dbc4",
         "0xe624c6089641c922b769f804bc5c8f1590378893",
         "0x314ba0212a95635763cfc6986ee207cc47f06271",
         "0xfaf56088c426c48e4b3a0b71efdd8fea5b9f9aaf",
         "0x4b5560f4edf8d2b1a9265f6e6e655278aeab0691",
         "0x7c4e8cdee3f6a4a3704528b4cf706b4d4c811cf5",
         "0xf009af0a5fe6d7825b7a4969d6e77ff7773210ed"]


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(m, p, tries=4):
    for _ in range(tries):
        d = curl(RPC, {"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
        if d and ("result" in d or "error" in d):
            return d
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("TIP", tip, datetime.datetime.now(datetime.UTC).strftime("%H:%M:%SZ"))
frm = tip - 21600
logs = []
f = frm
while f <= tip:
    t = min(f + 998, tip)
    d = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t),
                             "topics": [MOI, None]}])
    if d and d.get("result"):
        logs.extend(d["result"])
    f = t + 1
print("MOI 12h", len(logs))

rows = []
for e in logs:
    t1 = (e.get("topics") or [None, None])[1]
    tr = "0x" + t1[-40:].lower() if t1 else "?"
    data = e.get("data", "0x")[2:]
    w = [data[i:i + 64] for i in range(0, len(data), 64)]
    coll = int(w[6], 16) / 1e6 if len(w) > 6 else 0
    lev = int(w[7], 16) / 1e10 if len(w) > 7 else 0
    pair = int(w[0], 16) if w else -1
    buy = int(w[1], 16) if len(w) > 1 else -1
    rows.append((hx(e["blockNumber"]), tr, coll, lev, pair, buy, e["transactionHash"]))

for target in FOCUS:
    sub = [r for r in rows if r[1] == target]
    if not sub:
        print("=== %s : no MOI in 12h" % target[:12])
        continue
    # tx.from for each
    froms = collections.Counter()
    for r in sub:
        tx = rpc("eth_getTransactionByHash", [r[6]])
        fr = ((tx or {}).get("result") or {}).get("from", "").lower()
        froms[fr] += 1
    print("=== %s  n=%d sum=%.2f" % (target[:12], len(sub), sum(r[2] for r in sub)))
    for a, n in froms.most_common(5):
        cc = rpc("eth_getCode", [a, "latest"])
        code = (cc or {}).get("result") or ""
        k = "7702->" + code[8:48] if code.startswith("0xef0100") else ("PURE_EOA" if code == "0x" else "contract")
        nn = rpc("eth_getTransactionCount", [a, "latest"])
        print("    exec %s n=%d nonce=%s %s" % (a, n, hx((nn or {}).get('result', '0x0')), k))
    print("    pairs=%s levs=%s" % (sorted({r[4] for r in sub})[:8], sorted({round(r[3], 1) for r in sub})[:6]))
    for r in sorted(sub)[-6:]:
        b = rpc("eth_getBlockByNumber", [hex(r[0]), False])
        ts = hx(((b or {}).get("result") or {}).get("timestamp", "0x0"))
        print("      blk %d %s %8.2f pair%d %s lev%.2f" % (
            r[0], datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime("%H:%M:%SZ"),
            r[2], r[4], "LONG" if r[5] else "SHORT", r[3]))
