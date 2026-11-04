#!/usr/bin/env python3
"""run#160 probe: decode WHALE router txs (function selector + event topics) around the stop."""
import json, subprocess, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc".lower()
FROM, TO = 53420000, 53430000


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(m, p, tries=5):
    for _ in range(tries):
        d = curl(RPC, {"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
        if d and ("result" in d or "error" in d):
            return d
    return None


def hx(x):
    return int(x, 16)


TS = {}


def ts(bn):
    if bn not in TS:
        d = rpc("eth_getBlockByNumber", [hex(bn), False])
        TS[bn] = datetime.datetime.fromtimestamp(hx(d["result"]["timestamp"]), datetime.UTC).strftime("%H:%M:%SZ") if d else "?"
    return TS[bn]


logs = []
f = FROM
while f <= TO:
    t = min(f + 9000, TO)
    d = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t),
                             "topics": [None, "0x" + "0" * 24 + WHALE[2:]]}])
    if d and d.get("result"):
        logs.extend(d["result"])
    f = t + 1
logs.sort(key=lambda e: hx(e["blockNumber"]))
print("whale router logs in window:", len(logs))

SEEN = {}
for e in logs:
    bn = hx(e["blockNumber"])
    t0 = e["topics"][0]
    SEEN.setdefault(t0, []).append(e)
    print(f"{ts(bn)} blk {bn} ev {t0[:12]} ntopics {len(e['topics'])} datalen {len(e['data'])}")

print("\n=== distinct event signatures ===")
for t0, evs in SEEN.items():
    print(f"{t0} count={len(evs)}")

print("\n=== full decode of LAST 3 events + their tx input ===")
for e in logs[-3:]:
    bn = hx(e["blockNumber"])
    print(f"\n-- {ts(bn)} blk {bn} tx {e['transactionHash']}")
    print("   topic0", e["topics"][0])
    for i, t in enumerate(e["topics"][1:], 1):
        print(f"   topic{i}", t, "->", int(t, 16) if len(t) == 66 else "")
    words = [e["data"][2:][i:i + 64] for i in range(0, len(e["data"][2:]), 64)]
    for i, w in enumerate(words):
        iv = int(w, 16)
        print(f"   word{i}: {iv}  {iv/1e6:,.6f} (1e6)  {iv/1e10:,.6f} (1e10)  {iv/1e18:,.6f} (1e18)  asaddr 0x{w[-40:]}")
    tx = rpc("eth_getTransactionByHash", [e["transactionHash"]])
    if tx and tx.get("result"):
        r = tx["result"]
        print("   TX from", r["from"], "to", r["to"], "nonce", hx(r["nonce"]), "value", hx(r["value"]))
        print("   TX input selector:", r["input"][:10], "len", len(r["input"]))
        print("   TX input head:", r["input"][:200])
    rc = rpc("eth_getTransactionReceipt", [e["transactionHash"]])
    if rc and rc.get("result"):
        sel = rc["result"].get("logs", [])
        print("   receipt logs:", len(sel), "status", rc["result"].get("status"))
