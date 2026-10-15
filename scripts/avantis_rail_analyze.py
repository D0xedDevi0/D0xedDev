#!/usr/bin/env python3
import json, re, urllib.request, time, datetime, collections
RPC = "https://base-rpc.publicnode.com"

def rpc(m, p):
    last = None
    for i in range(6):
        try:
            r = urllib.request.Request(RPC, json.dumps({"jsonrpc": "2.0", "id": 1, "method": m, "params": p}).encode(),
                                       {"content-type": "application/json", "user-agent": "curl/8.5.0"})
            d = json.load(urllib.request.urlopen(r, timeout=60))
            if "result" in d:
                return d["result"]
            last = d
        except Exception as e:
            last = e
        time.sleep(2 + 2 * i)
    print("RPC FAIL", last)
    return None

hits = []
for line in open("rail_scan_out.txt"):
    m = re.match(r"HIT blk (\d+) (\d+) (\[.*\])$", line.strip())
    if m:
        blk, ts, arr = int(m.group(1)), int(m.group(2)), eval(m.group(3))
        hits.append((blk, ts, arr))

txs = [(blk, ts, h, to, sel) for blk, ts, arr in hits for h, to, sel in arr]
print(f"hit blocks={len(hits)} total txs={len(txs)}")
tsl = sorted(t for _, t, *_ in txs)
print("span UTC:", datetime.datetime.fromtimestamp(tsl[0], datetime.UTC).isoformat(),
      "->", datetime.datetime.fromtimestamp(tsl[-1], datetime.UTC).isoformat(),
      f"({tsl[-1]-tsl[0]}s)")
print("selectors:", collections.Counter(s for *_, s in txs))
print("targets:", collections.Counter(a for *_, a, _ in txs))

# fetch each tx: nonce + trader arg (first 32-byte word after selector, last 20 bytes)
rows = []
for blk, ts, h, to, sel in txs:
    tx = rpc("eth_getTransactionByHash", [h])
    if not tx:
        print("miss", h); continue
    inp = tx["input"][2:]
    trader = "0x" + inp[32:72][-40:]  # arg1
    rows.append((blk, ts, int(tx["nonce"], 16), trader, h))
rows.sort()
print(f"\nfetched {len(rows)} txs; nonce range {rows[0][2]}..{rows[-1][2]}")
print("distinct trader args:", collections.Counter(r[3] for r in rows))
print("\ntimeline:")
for blk, ts, n, trader, h in rows:
    print("  ", datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime("%H:%M:%S"), "blk", blk, "nonce", n, "trader", trader, h[:18])
