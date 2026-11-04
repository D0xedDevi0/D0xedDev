#!/usr/bin/env python3
"""run#149 probe3: characterize the COMMON FUNDER 0x97b9d210... and its fan-out."""
import json, subprocess, collections
from concurrent.futures import ThreadPoolExecutor

RPC = "https://base-rpc.publicnode.com"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
F = "0x97b9d2102a9a65a26e1ee82d59e42d1b73b68689"


def rpc(method, params, tries=3, timeout=50):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                            "-A", "Mozilla/5.0", "-X", "POST", "--data-binary",
                            json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}), RPC],
                           capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
        except Exception:
            continue
        if isinstance(d, dict):
            if "result" in d:
                return d["result"]
            if "error" in d:
                return {"__error__": d["error"]}
    return None


tip = int(rpc("eth_blockNumber", []), 16)
print("TIP", tip)
code = rpc("eth_getCode", [F, "latest"]) or ""
nonce = int(rpc("eth_getTransactionCount", [F, "latest"]), 16)
bal = int(rpc("eth_getBalance", [F, "latest"]), 16) / 1e18
print(f"FUNDER {F}\n  code={'EOA' if code=='0x' else code[:40]} len={(len(code)-2)//2} nonce={nonce} eth={bal:.6f}")

# USDC balance of funder
tb = rpc("eth_call", [{"to": USDC, "data": "0x70a08231" + "0" * 24 + F[2:]}, "latest"])
print("  USDC balance:", int(tb, 16) / 1e6 if tb and tb != "0x" else "?")

# fan-out: USDC out of F, count distinct recipients
CH = 50000
BACK = 3000000
ranges = []
for i in range(0, BACK, CH):
    hi = tip - i * 1 - 400000
    ranges.append((hi - CH, hi))
print(f"fan-out scan {len(ranges)} x {CH} blk (~{BACK/43200:.1f}d back from edge)")


def get(rng):
    lo, hi = rng
    return rng, rpc("eth_getLogs", [{"address": USDC, "fromBlock": hex(max(lo, 0)), "toBlock": hex(hi),
                                     "topics": [XFER, "0x" + "0" * 24 + F[2:]]}], tries=3)


recip = collections.Counter()
ramt = collections.Counter()
errs = 0
with ThreadPoolExecutor(max_workers=8) as ex:
    for rng, r in ex.map(get, ranges):
        if isinstance(r, list):
            for e in r:
                t = e.get("topics") or []
                if len(t) < 3:
                    continue
                a = "0x" + t[2][-40:]
                amt = int(e["data"], 16) / 1e6 if e["data"] != "0x" else 0
                recip[a] += 1
                ramt[a] += amt
        else:
            errs += 1
print("errs", errs, "distinct recipients", len(recip), "total transfers", sum(recip.values()))
print("=== recipients by transfer count (top 20) ===")
for a, c in recip.most_common(20):
    print(f"   {a} x{c:<4} sum={ramt[a]:>14,.2f}")
print("=== recipients by USDC sum (top 20) ===")
for a, s in ramt.most_common(20):
    print(f"   {a} sum={s:>14,.2f} x{recip[a]}")

# who funds the funder: earliest inbound in a wide lookback
to_t = "0x" + "0" * 24 + F[2:]
ins = []
for i in range(0, 3000000, CH):
    hi = tip - i - 400000
    r = rpc("eth_getLogs", [{"address": USDC, "fromBlock": hex(max(hi - CH, 0)), "toBlock": hex(hi),
                             "topics": [XFER, None, to_t]}], tries=2)
    if isinstance(r, list):
        for e in r:
            t = e.get("topics") or []
            ins.append((int(e["blockNumber"], 16), "0x" + t[1][-40:], int(e["data"], 16) / 1e6))
ins.sort()
print(f"=== funder's own inbound USDC: {len(ins)} logs in lookback ===")
if ins:
    fc = collections.Counter(x[1] for x in ins)
    print("  its earliest inbound:", ins[0])
    print("  its top inbound sources:")
    for a, c in fc.most_common(10):
        sm = sum(x[2] for x in ins if x[1] == a)
        print(f"    {a} x{c} sum={sm:,.2f}")
print("DONE")
