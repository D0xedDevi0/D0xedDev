#!/usr/bin/env python3
"""run#139 probe v2: NAME 0x74b2cb12 — funder of operator EOAs + the factory that deployed the proxy."""
import json, subprocess

RPCS = ["https://base.meowrpc.com","https://base.drpc.org","https://gateway.tenderly.co/public/base","https://base-pokt.nodies.app","https://mainnet.base.org"]
RPC = RPCS[0]
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
T = "0x74b2cb121fc5b057dd66b582dfc263153263104b"
IMPL = "0x00000110dcdedc9581cb5ecb8467282f2926534d"
OPS = ["0x30556a3dcc70231ef98401884979a3c329a7bbc3",
       "0x248252caf5b1ee97351a09d1c7aa725d0d57b4ba",
       "0xb3f9e39b2984da2ef3b898e0d3bff911dbb772b8",
       "0x7c97dcf0d82006c959bc1fa27d3a5bc57d420aaa",
       "0x387a30c267e6f7ca9262ca12cd7ee7e48ffbb769",
       "0x97dfa706d308d6d1d29fdcf25c7f18a6a4a82096",
       "0xf30d737255c8994e8fd3f2d5d752197232f24932",
       "0xb2c7d88364eb367a1160bce835141bd902a2677c"]


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(m, p, tries=6):
    for i in range(tries):
        u = RPCS[i % len(RPCS)]
        d = curl(u, {"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
        if d and "result" in d and d["result"] is not None:
            return d
        if d and "error" in d and "pruned" not in str(d["error"]):
            return d
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def nonce_at(a, blk):
    d = rpc("eth_getTransactionCount", [a, hex(blk)])
    return hx((d or {}).get("result", "0x0"))


def code_at(a, blk):
    d = rpc("eth_getCode", [a, hex(blk)])
    return (d or {}).get("result") or "0x"


tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("TIP", tip)

# --- 1. earliest block each operator EOA had nonce>=1  -> funder ---
def first_nonce_block(a, lo, hi):
    # binary search first block where nonce >= 1
    if nonce_at(a, hi) == 0:
        return None
    while lo < hi:
        mid = (lo + hi) // 2
        if nonce_at(a, mid) >= 1:
            hi = mid
        else:
            lo = mid + 1
    return lo


for a in OPS:
    b = first_nonce_block(a, 1, tip)
    if b is None:
        print(f"  {a} nonce0 at tip")
        continue
    d = rpc("eth_getBlockByNumber", [hex(b), True])
    blk = (d or {}).get("result") or {}
    funder = None
    for tx in blk.get("transactions", []) or []:
        if tx.get("from", "").lower() == a:
            continue
        if (tx.get("to") or "").lower() == a:
            funder = tx["from"]
            break
    print(f"  OP {a} first_active_blk={b} funder_tx_from={funder}")
    if funder:
        cf = code_at(funder, b)
        kind = "EOA" if cf == "0x" else ("7702" if cf.startswith("0xef0100") else f"contract len={(len(cf)-2)//2}")
        print(f"        funder {funder} {kind}")

# --- 2. earliest block T had code -> the deployment tx (factory) ---
def first_code_block(a, lo, hi):
    if code_at(a, hi) == "0x":
        return None
    while lo < hi:
        mid = (lo + hi) // 2
        if code_at(a, mid) != "0x":
            hi = mid
        else:
            lo = mid + 1
    return lo


cb = first_code_block(T, 1, tip)
print("T first_code_blk", cb)
if cb:
    d = rpc("eth_getBlockByNumber", [hex(cb), True])
    blk = (d or {}).get("result") or {}
    print("  txs in that block:", len(blk.get("transactions", []) or []))
    for tx in blk.get("transactions", []) or []:
        inp = (tx.get("input") or "").lower()
        if T[2:].lower() in inp or IMPL[2:].lower() in inp:
            print("  DEPLOYER-ish tx:", tx["from"], "->", tx.get("to"), "hash", tx["hash"])
            cf = code_at(tx["from"], cb)
            print("   deployer code:", ("EOA" if cf == "0x" else f"contract len={(len(cf)-2)//2}"))
            print("   input head:", inp[:600])
        # also log any contract creation (to == null)
        if tx.get("to") is None:
            print("  contract-creation tx:", tx["from"], tx["hash"], ((tx.get("input") or "")[:200]))
