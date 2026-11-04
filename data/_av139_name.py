#!/usr/bin/env python3
"""run#139 probe: NAME 0x74b2cb12 / impl 0x00000110dcdedc9581cb5ecb8467282f2926534d."""
import json, subprocess, datetime, re

RPC = "https://base-rpc.publicnode.com"
T = "0x74b2cb121fc5b057dd66b582dfc263153263104b"
IMPL = "0x00000110dcdedc9581cb5ecb8467282f2926534d"
SLOTS = {
    "EIP1967_impl": "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc",
    "EIP1967_admin": "0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103",
    "EIP1967_beacon": "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50",
    "Ownable_slot": "0x0000000000000000000000000000000000000000000000000000000000000000",
}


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


print("T", T)
print("IMPL", IMPL)

for name, slot in SLOTS.items():
    d = rpc("eth_getStorageAt", [IMPL, slot, "latest"])
    v = (d or {}).get("result")
    print(f"  IMPL storage[{name}] = {v}")
    d2 = rpc("eth_getStorageAt", [T, slot, "latest"])
    print(f"  PROXY storage[{name}] = {(d2 or {}).get('result')}")

# bytecode strings from impl
cd = rpc("eth_getCode", [IMPL, "latest"])
code = (cd or {}).get("result") or "0x"
print("IMPL codelen", (len(code) - 2) // 2)
raw = bytes.fromhex(code[2:])
strs = re.findall(rb"[\x20-\x7e]{6,}", raw)
print("ASCII strings in impl code:")
seen = []
for s in strs:
    t = s.decode()
    if t not in seen:
        seen.append(t)
        print("   ", t[:100])

# clone detection: count how many *contracts* in the window call the router with topic1=T (already known).
# Instead: does the impl appear as the EIP1967 impl of other proxies? sample: check known fleet addrs.
OTHERS = ["0x5af42746a8af42d8a4708df238c53f1f71abf0e0",
          "0x36d3cbd83961868398d056efbf50f5ce15528c0d",
          "0x7702cb554e6bfb442cb743a7df23154544a7176c",
          "0x612373d7003d694220f7800eeaf8e3924c0951d3"]
for o in OTHERS:
    cd2 = rpc("eth_getCode", [o, "latest"])
    c2 = (cd2 or {}).get("result") or "0x"
    print(f"  OTHER {o[:12]} codelen={(len(c2)-2)//2} head={c2[:42]}")

# does the impl also back other minimal proxies? scan a recent window for CREATE-like clones is heavy;
# instead query the proxy's own tx history via RPC-free: check nonce
n = rpc("eth_getTransactionCount", [T, "latest"])
print("PROXY nonce", hx((n or {}).get("result", "0x0")))
ni = rpc("eth_getTransactionCount", [IMPL, "latest"])
print("IMPL nonce", hx((ni or {}).get("result", "0x0")))

# operator EOA funding: sample operator EOAs from last-2000-block router traffic, get their tx count
logs = []
tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
frm = tip - 2000
f = frm
while f <= tip:
    t = min(f + 998, tip)
    d = rpc("eth_getLogs", [{"address": "0x44914408af82bC9983bbb330e3578E1105e11d4e",
                             "fromBlock": hex(f), "toBlock": hex(t),
                             "topics": [None, "0x000000000000000000000000" + T[2:]]}])
    if d and d.get("result"):
        logs.extend(d["result"])
    f = t + 1
ops = []
for e in logs[:60]:
    tx = rpc("eth_getTransactionByHash", [e["transactionHash"]])
    r = (tx or {}).get("result") or {}
    if r.get("from"):
        ops.append(r["from"].lower())
ops = list(dict.fromkeys(ops))
print("OPERATOR EOAs sampled:", len(ops))
for a in ops[:12]:
    nc = rpc("eth_getTransactionCount", [a, "latest"])
    cd3 = rpc("eth_getCode", [a, "latest"])
    c3 = (cd3 or {}).get("result") or "0x"
    k = "7702->" + c3[8:48] if c3.startswith("0xef0100") else ("EOA" if c3 == "0x" else "contract")
    print(f"   {a} nonce={hx((nc or {}).get('result','0x0'))} {k}")
