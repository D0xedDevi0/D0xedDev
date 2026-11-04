#!/usr/bin/env python3
"""run#141b: exact DelegateSet census for T=0x74b2cb12 (publicnode, 998-block chunks)."""
import json, subprocess, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
T = "0x74b2cb121fc5b057dd66b582dfc263153263104b"
DS = "0xd15a2994a2be5b325d8cf542ec472b0d5ad99afd2a4ad83fccf716de4e4c2816"
DR = "0xe8514dd4be968431135580c26314ec35afafc8178268603f99625584960d9c16"


def rpc(method, params, tries=3):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "30", "-A", "Mozilla/5.0",
                            "-H", "Content-Type: application/json", "-X", "POST",
                            "--data-binary", json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}), RPC],
                           capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
        except Exception:
            continue
        if "result" in d and d["result"] is not None:
            return d["result"]
    return None


tip = int(rpc("eth_blockNumber", []), 16)
frm = 51000000
print("census", frm, "->", tip, flush=True)
sets, rem = {}, {}
f = frm
chunks = errs = 0
while f <= tip:
    t = min(f + 998, tip)
    r = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t), "topics": [DS, "0x" + "0" * 24 + T[2:].lower()]}])
    chunks += 1
    if r is None:
        errs += 1
    else:
        for e in r:
            tp = e.get("topics") or []
            dg = "0x" + tp[2][-40:] if len(tp) >= 3 else None
            if dg:
                sets[dg] = int(e["blockNumber"], 16)
    f = t + 1
    if chunks % 400 == 0:
        print(f"  {chunks} chunks errs={errs} delegates={len(sets)}", flush=True)
print(f"DELEGATE_SET: chunks={chunks} errs={errs} distinct={len(sets)}", flush=True)
for a, b in sorted(sets.items(), key=lambda x: x[1]):
    print(f"   {a} firstSeenBlk={b}", flush=True)

# removals too (topic1 may be trader, delegate in topic2)
f = frm
while f <= tip:
    t = min(f + 998, tip)
    r = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t), "topics": [DR, "0x" + "0" * 24 + T[2:].lower()]}])
    if r:
        for e in r:
            tp = e.get("topics") or []
            if len(tp) >= 3:
                rem["0x" + tp[2][-40:]] = int(e["blockNumber"], 16)
    f = t + 1
print("DELEGATE_REMOVED distinct:", len(rem), flush=True)
for a, b in sorted(rem.items(), key=lambda x: x[1]):
    print(f"   {a} blk={b}", flush=True)

active = [a for a in sets if a not in rem]
print(f"ACTIVE(never removed)={len(active)}")
for a in active:
    c = rpc("eth_getCode", [a, "latest"]) or "0x"
    cc = "EOA" if c == "0x" else ("7702->" + c[8:48] if c.startswith("0xef0100") else f"contract {(len(c)-2)//2}")
    n = rpc("eth_getTransactionCount", [a, "latest"])
    print(f"   {a} nonce={int(n,16) if n else '?'} {cc}")
