#!/usr/bin/env python3
"""run#149 probe: FX/index nonce-0 EOA cohort -> funding source + book identity.
#148 trigger (f): a COMMON USDC funder or near-identical books would convert the
cohort from 'gasless traders' into a verifiable agent fleet."""
import json, subprocess, collections, sys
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
    "0x1e5c9d98aa6e2518caf62ebd68a9b311a9e748b7",
    "0x19296e08d2f8d83d771666a679ae84f95fefa0cc",
    "0xf009af0a5fe6d7825b7a4969d6e77ff7773210ed",
    "0xd52a9faddcd2bbc19c210fe8c9f877d6f724e5c9",
]


def rpc(method, params, tries=3, timeout=45):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                            "-A", "Mozilla/5.0", "-X", "POST", "--data-binary",
                            json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}), RPC],
                           capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
        except Exception:
            continue
        if isinstance(d, dict) and ("result" in d or "error" in d):
            return d
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def nd(t):
    return 1 if t else 0


def chunked(addr, frm, to, topics=None, chunk=9000):
    out, errs = [], 0
    f = frm
    while f <= to:
        t = min(f + chunk - 1, to)
        params = {"address": addr, "fromBlock": hex(f), "toBlock": hex(t)}
        if topics:
            params["topics"] = topics
        d = rpc("eth_getLogs", [params])
        if d is None or "error" in d or d.get("result") is None:
            errs += 1
        else:
            out.extend(d["result"])
        f = t + 1
    return out, errs


tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("TIP", tip)

# --- 1. wallet fundamentals ---
print("\n=== WALLET FUNDAMENTALS ===")


def fund(a):
    nonce = hx((rpc("eth_getTransactionCount", [a, "latest"]) or {}).get("result"))
    bal = hx((rpc("eth_getBalance", [a, "latest"]) or {}).get("result"))
    code = (rpc("eth_getCode", [a, "latest"]) or {}).get("result") or ""
    cc = "7702->0x" + code[8:48] if code.startswith("0xef0100") else ("EOA" if code == "0x" else "contract")
    return a, nonce, bal / 1e18, cc


with ThreadPoolExecutor(max_workers=6) as ex:
    for a, nonce, bal, cc in ex.map(fund, COHORT):
        print(f"  {a} nonce={nonce:<6} eth={bal:.8f} {cc}")

# --- 2. inbound USDC: common funder? (OR-filtered on topic2 = single sweep) ---
print("\n=== INBOUND USDC TRANSFERS (cohort as a SET, OR-filtered) ===")
to_topics = ["0x" + "0" * 24 + a[2:] for a in COHORT]
WINDOW = 400000
frm = tip - WINDOW
for cs in (50000, 20000, 9000):
    probe, perr = chunked(USDC, tip - cs, tip, [XFER, None, to_topics], chunk=cs)
    if perr == 0:
        print(f"  chunk test: {cs} accepted ({len(probe)} logs)")
        break
    print(f"  chunk test: {cs} -> errs={perr}")

logs, errs = chunked(USDC, frm, tip, [XFER, None, to_topics], chunk=cs)
print(f"  window {frm}..{tip} ({WINDOW} blk ~{WINDOW/43200:.1f}d)  inbound_logs={len(logs)} errs={errs}")

funders = collections.Counter()
first_in = {}
for e in logs:
    t = e.get("topics") or []
    if len(t) < 3:
        continue
    frm_a = "0x" + t[1][-40:]
    to_a = "0x" + t[2][-40:]
    amt = int(e["data"], 16) / 1e6 if e.get("data") not in (None, "0x") else 0
    funders[frm_a] += 1
    bn = hx(e["blockNumber"])
    k = to_a.lower()
    if k not in first_in or bn < first_in[k][0]:
        first_in[k] = (bn, frm_a, amt, e["transactionHash"])
for a in COHORT:
    k = a.lower()
    if k in first_in:
        bn, f, amt, tx = first_in[k]
        print(f"  {a} first_inbound blk={bn} from={f} amt={amt:,.2f} tx={tx[:22]}")
    else:
        print(f"  {a} NO inbound USDC in window (funded earlier)")
print("  TOP FUNDERS of cohort inbound USDC:")
for f, c in funders.most_common(12):
    print(f"    {f}  x{c}")

# --- 3. books: identity / mirror check ---
print("\n=== BOOKS (core/user-data) ===")
for a in COHORT:
    d = None
    for _ in range(3):
        p = subprocess.run(["curl", "-s", "--max-time", "25", "-A", "Mozilla/5.0",
                            f"https://core.avantisfi.com/user-data?trader={a}"], capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
            break
        except Exception:
            continue
    if not isinstance(d, dict):
        print(f"  {a} read failed")
        continue
    pos = d.get("positions", [])
    pairs = collections.Counter(x.get("pairIndex") for x in pos)
    levs = sorted({str(x.get("leverage")) for x in pos})
    coll = sum(int(x.get("collateral", 0)) / 1e6 for x in pos)
    sides = collections.Counter(x.get("long") for x in pos)
    print(f"  {a} pos={len(pos):<3} coll={coll:>12,.2f} uwPnl={d.get('unrealizedPnl')} sides={dict(sides)} levs={levs[:8]} pairs={dict(pairs.most_common(8))}")
print("DONE")
