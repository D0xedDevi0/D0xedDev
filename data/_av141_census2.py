#!/usr/bin/env python3
import json, subprocess
RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
T = "0x74b2cb121fc5b057dd66b582dfc263153263104b"
DS = "0xd15a2994a2be5b325d8cf542ec472b0d5ad99afd2a4ad83fccf716de4e4c2816"
DR = "0xe8514dd4be968431135580c26314ec35afafc8178268603f99625584960d9c16"


def rpc(m, p, tries=3):
    for _ in range(tries):
        o = subprocess.run(["curl", "-s", "--max-time", "25", "-A", "Mozilla/5.0",
                            "-H", "Content-Type: application/json", "-X", "POST",
                            "--data-binary", json.dumps({"jsonrpc": "2.0", "id": 1, "method": m, "params": p}), RPC],
                           capture_output=True, text=True).stdout
        try:
            d = json.loads(o)
        except Exception:
            continue
        if "result" in d and d["result"] is not None:
            return d["result"]
    return None


tip = int(rpc("eth_blockNumber", []), 16)
frm = 51100000
print("tip", tip, "range", frm, tip, (tip - frm), flush=True)
sets, rem = {}, {}
for topic, label, store in ((DS, "SET", sets), (DR, "REMOVED", rem)):
    f, errs, ch = frm, 0, 0
    while f <= tip:
        t = min(f + 9999, tip)
        r = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t),
                                 "topics": [topic, "0x" + "0" * 24 + T[2:].lower()]}])
        ch += 1
        if r is None:
            errs += 1
        else:
            for e in r:
                tp = e.get("topics") or []
                if len(tp) >= 3:
                    store["0x" + tp[2][-40:]] = int(e["blockNumber"], 16)
                else:
                    d = e.get("data", "0x")[2:]
                    if len(d) >= 64:
                        store["0x" + d[24:64]] = int(e["blockNumber"], 16)
        f = t + 1
    print(f"{label}: chunks={ch} errs={errs} distinct={len(store)}", flush=True)
    for a, b in sorted(store.items(), key=lambda x: x[1]):
        print("   ", a, "blk", b, flush=True)

active = [a for a in sets if a not in rem]
print(f"ACTIVE(never removed)={len(active)}")
for a in sorted(active):
    c = rpc("eth_getCode", [a, "latest"]) or "0x"
    cc = "EOA" if c == "0x" else ("7702->" + c[8:48] if c.startswith("0xef0100") else f"contract {(len(c)-2)//2}")
    n = rpc("eth_getTransactionCount", [a, "latest"])
    print(f"   {a} nonce={int(n,16) if n else '?'} {cc}")
