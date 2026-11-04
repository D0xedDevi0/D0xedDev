#!/usr/bin/env python3
"""run#149 probe2: TRUE first inbound USDC per cohort wallet (long lookback),
and same-block co-firing check across the cohort."""
import json, subprocess, collections
from concurrent.futures import ThreadPoolExecutor

RPC = "https://base-rpc.publicnode.com"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"

COHORT = [
    "0x055a36e1b88b05c6c20abeb222a0cdc823cfadc4",
    "0x6f77637a6b6a710ed33daffd5a1c4241ec6b92f1",
    "0x3e367e2ba1f8a87c9cc59e68204f899934afb90f",
    "0x14de4f135586dcbcefa27947fa65b1eda8c44694",
    "0x86767e02333b1efa7420c42edaf7ed7d26bb8247",
    "0x4240fa2ea4ba2598a0442b281a96a2ac4fca3836",
    "0xe209de8aedccf4733640c343b904ae0d64bf7be3",
]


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

to_topics = ["0x" + "0" * 24 + a[2:] for a in COHORT]

# how far back can we go per call?
for span in (200000, 100000, 50000):
    r = rpc("eth_getLogs", [{"address": USDC, "fromBlock": hex(tip - span), "toBlock": hex(tip),
                             "topics": [XFER, None, to_topics]}])
    if isinstance(r, list):
        print(f"range test {span}: OK ({len(r)} logs)")
        break
    print(f"range test {span}: {str(r)[:120]}")

CH = 20000
NCH = 120          # 120 * 20k = 2.4M blocks back from the 400k edge => ~2.8M total
EDGE = tip - 400000
starts = [EDGE - (i + 1) * CH * 1 for i in range(0, NCH)]
ranges = []
for i in range(NCH):
    hi = EDGE - i * CH
    lo = hi - CH
    ranges.append((lo, hi))
print(f"scanning {len(ranges)} chunks of {CH} back from {EDGE}")


def get(rng):
    lo, hi = rng
    r = rpc("eth_getLogs", [{"address": USDC, "fromBlock": hex(max(lo, 0)), "toBlock": hex(hi),
                             "topics": [XFER, None, to_topics]}], tries=3)
    return rng, r


per = collections.defaultdict(list)
errs = 0
with ThreadPoolExecutor(max_workers=10) as ex:
    for rng, r in ex.map(get, ranges):
        if isinstance(r, list):
            for e in r:
                t = e.get("topics") or []
                if len(t) < 3:
                    continue
                per[t[2][-40:]].append((int(e["blockNumber"], 16), "0x" + t[1][-40:],
                                        int(e["data"], 16) / 1e6 if e["data"] != "0x" else 0))
        else:
            errs += 1
print("errs", errs)
print("=== EARLIEST INBOUND USDC (this 2.4M-block lookback) ===")
for a in COHORT:
    k = a[2:]
    if k in per:
        per[k].sort()
        bn, f, amt = per[k][0]
        print(f"  {a} n_in={len(per[k]):<4} earliest blk={bn} from={f} amt={amt:,.2f}  (tip-{tip-bn} blk ~{(tip-bn)/43200:.1f}d)")
    else:
        print(f"  {a} no inbound in lookback")
print("=== funder histogram across whole lookback ===")
fh = collections.Counter()
for k, v in per.items():
    for bn, f, amt in v:
        fh[f] += 1
for f, c in fh.most_common(15):
    print(f"   {f} x{c}")
print("DONE")
