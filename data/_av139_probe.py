#!/usr/bin/env python3
"""run#139 helper: identify the NEW high-count router contract sender 0x74b2cb12."""
import json, subprocess, datetime, collections

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
T = "0x74b2cb121fc5b057dd66b582dfc263153263104b"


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

cd = rpc("eth_getCode", [T, "latest"])
print("CODE:", (cd or {}).get("result"))

# all router logs where topic1 == this contract, last 5000 blocks
frm = tip - 5000
logs = []
f = frm
while f <= tip:
    t = min(f + 998, tip)
    d = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t),
                             "topics": [None, "0x000000000000000000000000" + T[2:]]}])
    if d and d.get("result"):
        logs.extend(d["result"])
    f = t + 1
print("ROUTER LOGS for", T[:10], "over last 5000 blocks:", len(logs))

# callers
callers = collections.Counter()
sigs = collections.Counter()
for e in logs[:200]:
    tx = rpc("eth_getTransactionByHash", [e["transactionHash"]])
    r = (tx or {}).get("result") or {}
    if r.get("from"):
        callers[r["from"].lower()] += 1
    sigs[(e.get("topics") or ["?"])[0][:18]] += 1
print("DISTINCT CALLERS(tx.from):", len(callers))
for a, n in callers.most_common(10):
    cc = rpc("eth_getCode", [a, "latest"])
    code = (cc or {}).get("result") or ""
    k = "7702->" + code[8:48] if code.startswith("0xef0100") else ("PURE_EOA" if code == "0x" else "contract")
    print(f"   {a} n={n} {k}")
print("EVENT SIGS in its traffic:")
for s, n in sigs.most_common(8):
    print(f"   {s} n={n}")

# sample tx times
if logs:
    for e in logs[:3]:
        bn = hx(e["blockNumber"])
        b = rpc("eth_getBlockByNumber", [hex(bn), False])
        ts = hx(((b or {}).get("result") or {}).get("timestamp", "0x0"))
        print("   sample blk", bn, datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime("%H:%M:%SZ"),
              "topic0", (e.get("topics") or ["?"])[0][:20], e["transactionHash"][:24])
