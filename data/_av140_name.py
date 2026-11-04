#!/usr/bin/env python3
"""run#140 naming probe: delegate census for T (0x74b2cb12) + funder reach."""
import json, subprocess, datetime

RPCS = ["https://base-rpc.publicnode.com",
        "https://base.meowrpc.com",
        "https://base.drpc.org",
        "https://gateway.tenderly.co/public/base",
        "https://base-pokt.nodies.app"]
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
MODULE = "0xe6D7dF4006fE2F4bF220Aa804D603C0C35B6c206"
T = "0x74b2cb121fc5b057dd66b582dfc263153263104b"
FUNDER = "0x69de6e2c142b55bc450a628b6ef4cf971814930f"
RPC = RPCS[0]
NOW = datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M UTC")


def curl(url, payload, timeout=60):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(method, params, url=None, tries=3):
    url = url or RPC
    for _ in range(tries):
        d = curl(url, {"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
        if d and ("result" in d or "error" in d):
            return d
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def cast(*a):
    return subprocess.run(["/opt/data/.foundry/bin/cast", *a], capture_output=True, text=True).stdout.strip()


def getlogs(addr, frm, to, topics, url=None):
    out, errs = [], 0
    f = frm
    while f <= to:
        t = min(f + 24999, to)
        d = rpc("eth_getLogs", [{"address": addr, "fromBlock": hex(f), "toBlock": hex(t), "topics": topics}], url=url)
        if d is None or d.get("result") is None:
            errs += 1
        else:
            out.extend(d["result"])
        f = t + 1
    return out, errs


print(f"=== run#140 naming probe {NOW} ===")
tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("TIP", tip)

DS = cast("keccak", "DelegateSet(address,address,uint256)")
DR = cast("keccak", "DelegateRemoved(address,address)")
t1T = "0x000000000000000000000000" + T[2:].lower()
print("DelegateSet topic0", DS, "| DelegateRemoved topic0", DR)

# 1) who emits DelegateSet? module vs router, last 100k blocks
frm = tip - 100000
for addr, label in ((MODULE, "MODULE"), (ROUTER, "ROUTER")):
    d = rpc("eth_getLogs", [{"address": addr, "fromBlock": hex(frm), "toBlock": hex(tip), "topics": [DS]}])
    n = len(d["result"]) if d and d.get("result") is not None else "ERR " + json.dumps(d)[:110]
    print(f"{label} DelegateSet last 100k: {n}")

# 2) multipleDelegations(T, delegate) semantics on real operators
print("multipleDelegations(T, delegate):")
for op in ["0x30556a3dcc70231ef98401884979a3c329a7bbc3", "0x248252caf5b1ee97351a09d1c7aa725d0d57b4ba",
           "0x7c97dcf0d82006c959bc1fa27d3a5bc57d420aaa", "0x387a30c267e6f7ca9262ca12cd7ee7e48ffbb769"]:
    r = cast("call", ROUTER, "multipleDelegations(address,address)(bool,uint256)", op, T, "-r", RPC, "--json")
    print(f"  {op[:12]} -> {r[:120]}")

# 3) full-history DelegateSet census for T (router is the emitter; module delegatecalls)
for addr, label in ((ROUTER, "ROUTER"),):
    logs, errs = getlogs(addr, 42000000, tip, [DS, t1T])
    dels = {}
    for e in logs:
        tp = e.get("topics") or []
        if len(tp) > 2:
            dels[tp[2][-40:]] = e["blockNumber"]
    print(f"{label} DelegateSet for T: n={len(logs)} distinct_delegates={len(dels)} errs={errs}")
    if dels:
        order = sorted(dels.items(), key=lambda x: hx(x[1]))
        for a, b in order[:6]:
            print("     earliest delegate 0x" + a, "blk", hx(b))
        for a, b in order[-4:]:
            print("     latest   delegate 0x" + a, "blk", hx(b))

# 4) trace_filter availability for the funder (native transfer census)
print("trace_filter (fromAddress=funder, last 5k):")
for url in RPCS[1:]:
    d = rpc("trace_filter", [{"fromBlock": hex(tip - 5000), "toBlock": hex(tip), "fromAddress": [FUNDER]}], url=url)
    if d is None:
        print(f"  {url} -> no response")
    elif "error" in d:
        print(f"  {url} -> {str(d['error'])[:100]}")
    else:
        print(f"  {url} -> OK n={len(d.get('result', []))}")

print("DONE")
