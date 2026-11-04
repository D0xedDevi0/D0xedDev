#!/usr/bin/env python3
"""run#141 naming probe.

Carried facts: T=0x74b2cb12 is a Coinbase Smart Wallet (impl 0x00000110dcde..) with 15+
rotating delegates, all EIP-7702 accounts delegated to 0x5af42746a8af42d8a4708df238c53f1f71abf0e0
which runs ~60% of venue order flow. 0x5af42746 is UNVERIFIED with 0 web hits.
Goals: (1) name the impl / its deployer, (2) see if sibling impls share one deployer,
(3) exact census of T's DelegateSet delegates.
"""
import json, subprocess, collections, datetime

RPCS = ["https://base.meowrpc.com", "https://base.drpc.org", "https://base-pokt.nodies.app",
        "https://gateway.tenderly.co/public/base", "https://base-rpc.publicnode.com"]
ARCH = ["https://base.meowrpc.com", "https://base.drpc.org",
        "https://gateway.tenderly.co/public/base", "https://base-pokt.nodies.app"]
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
T = "0x74b2cb121fc5b057dd66b582dfc263153263104b"
DELEGATE_SET = "0xd15a2994a2be5b325d8cf542ec472b0d5ad99afd2a4ad83fccf716de4e4c2816"


def curl(url, payload=None, timeout=30):
    if payload is None:
        cmd = ["curl", "-s", "--max-time", str(timeout), "-A", "Mozilla/5.0", url]
    else:
        cmd = ["curl", "-s", "--max-time", str(timeout), "-A", "Mozilla/5.0",
               "-H", "Content-Type: application/json", "-X", "POST",
               "--data-binary", json.dumps(payload), url]
    return subprocess.run(cmd, capture_output=True, text=True).stdout


def rpc(method, params, tries=2, pool=None):
    for rurl in (pool or RPCS):
        for _ in range(tries):
            try:
                d = json.loads(curl(rurl, {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}))
            except Exception:
                continue
            if "result" in d and d["result"] is not None:
                return d["result"], rurl
            if "error" in d:
                break
    return None, None


def hx(x):
    return int(x, 16)


def cls_of(code):
    code = code or "0x"
    if code == "0x":
        return "PURE_EOA"
    if code.startswith("0xef0100"):
        return "7702->" + code[8:48]
    return f"contract len={(len(code)-2)//2}"


def ascii_strings(code, minlen=5):
    raw = bytes.fromhex(code[2:])
    out, cur = [], []
    for ch in raw:
        if 32 <= ch < 127:
            cur.append(chr(ch))
        else:
            if len(cur) >= minlen:
                out.append("".join(cur))
            cur = []
    if len(cur) >= minlen:
        out.append("".join(cur))
    return out


print("=== run#141 naming probe", datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M UTC"), "===")
tip, ru = rpc("eth_blockNumber", [])
tip = hx(tip)
print("TIP", tip, "via", ru)

# ---------- 1. discover 7702 impls in current order flow ----------
frm = tip - 100000
print(f"\n[1] harvesting 7702 impls from router callers over {frm}..{tip} (50k chunks)")
impls = collections.Counter()
callers = collections.defaultdict(set)
f = frm
while f <= tip:
    t = min(f + 49999, tip)
    r, _ = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t)}], pool=ARCH)
    if r:
        for e in r:
            t1 = (e.get("topics") or [None, None])[1]
            if t1:
                callers["0x" + t1[-40:]].add(1)
    f = t + 1
    if (f - frm) % 600000 < 50000:
        print(f"   ...{f} scanned, {len(callers)} callers", flush=True)

print(f"   distinct callers in 100k blocks: {len(callers)}")
for a in sorted(callers):
    c, _ = rpc("eth_getCode", [a, "latest"])
    cc = cls_of(c)
    if cc.startswith("7702->"):
        impls["0x" + cc[6:]] += 1
print("   IMPLS seen (full 7702 designators):")
for i, n in impls.most_common():
    print(f"      {i}  callers={n}")

# ---------- 2. characterize each impl ----------
TARGET_IMPLS = list(impls.keys())
if "0x5af42746a8af42d8a4708df238c53f1f71abf0e0" not in TARGET_IMPLS:
    TARGET_IMPLS.append("0x5af42746a8af42d8a4708df238c53f1f71abf0e0")
print(f"\n[2] characterizing {len(TARGET_IMPLS)} impls")
for a in TARGET_IMPLS:
    code, ru = rpc("eth_getCode", [a, "latest"])
    print(f"   {a} len={(len(code or '0x')-2)//2} via={ru}")
    strs = [s for s in ascii_strings(code or "0x") if not s.startswith("0x") and not s.isdigit()]
    print(f"      strings: {strs[:30]}")
    sb = curl(f"https://sourcify.dev/server/v2/contract/8453/{a}?fields=match,sources,abi", timeout=40)
    try:
        d = json.loads(sb)
        print(f"      sourcify match={d.get('match')} sources={list((d.get('sources') or {}).keys())[:5]}")
    except Exception:
        print(f"      sourcify: {sb[:120]}")

# ---------- 3. deployment block bisect for the top impl ----------
if TARGET_IMPLS:
    IMPL = TARGET_IMPLS[0]
    print(f"\n[3] bisecting deployment block for {IMPL}")
    lo, hi = 1000000, tip
    while lo < hi:
        mid = (lo + hi) // 2
        c, _ = rpc("eth_getCode", [IMPL, hex(mid)], pool=ARCH)
        if c is None:
            print("      state fetch failed at", mid)
            break
        if c != "0x":
            hi = mid
        else:
            lo = mid + 1
    print(f"      deployment block ~{lo} ({datetime.datetime.fromtimestamp(hx((rpc('eth_getBlockByNumber',[hex(lo),False])[0] or {}).get('result',{}).get('timestamp','0x0')), datetime.UTC).strftime('%Y-%m-%d') if rpc('eth_getBlockByNumber',[hex(lo),False])[0] else '?'})")

# ---------- 4. trace_block at deployment block -> deployer ----------
def trace_block(bn):
    for rurl in ["https://base.drpc.org", "https://base.meowrpc.com"]:
        out = curl(rurl, {"jsonrpc": "2.0", "id": 1, "method": "trace_block", "params": [hex(bn)]}, timeout=45)
        try:
            d = json.loads(out)
            if "result" in d and d["result"]:
                return d["result"], rurl
        except Exception:
            pass
    return None, None

print(f"\n[4] trace_block {lo} -> find CREATE of {IMPL}")
tr, ru = trace_block(lo)
if tr:
    print(f"   {len(tr)} traces via {ru}")
    for x in tr:
        res = x.get("result") or {}
        act = x.get("action") or {}
        created = res.get("address")
        if created and created.lower() == IMPL.lower():
            print(f"   DEPLOYER FOUND: {act.get('from')}  tx={x.get('transactionHash')}")
            fr = act.get("from")
            if fr:
                n, _ = rpc("eth_getTransactionCount", [fr, "latest"])
                c, _ = rpc("eth_getCode", [fr, "latest"])
                print(f"      deployer nonce={n} code={cls_of(c)}")
                # its newest outgoing txs: get its most recent tx hashes via trace at tip? just nonce + balance
                bal, _ = rpc("eth_getBalance", [fr, "latest"])
                print(f"      deployer balance={int(bal,16)/1e18:.4f} ETH")
                po = curl(f"https://sourcify.dev/server/v2/contract/8453/{fr}?fields=match,sources", timeout=40)
                print(f"      sourcify(deployer)={po[:200]}")
else:
    print("   trace_block unavailable")

# ---------- 5. T DelegateSet census ----------
print(f"\n[5] DelegateSet census for T (50k chunks, retries)")
T_TOPIC = "0x" + "0" * 24 + T[2:].lower()
delegates, errs, chunks = set(), 0, 0
f = 33000000
while f <= tip:
    t = min(f + 49999, tip)
    r, _ = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t),
                                "topics": [DELEGATE_SET, T_TOPIC]}], tries=3, pool=ARCH)
    chunks += 1
    if r is None:
        errs += 1
    else:
        for e in r:
            d = e["data"][2:]
            for i in range(0, len(d), 64):
                w = d[i:i + 64]
                if len(w) == 64:
                    cand = "0x" + w[-40:]
                    if cand != "0x" + "0" * 40:
                        # delegate is usually topic2 or first data word
                        delegates.add(cand)
    f = t + 1
    if chunks % 30 == 0:
        print(f"   ...{chunks} chunks, {len(delegates)} cands, {errs} errs", flush=True)
delegates2 = set()
f = 33000000
while f <= tip:
    t = min(f + 49999, tip)
    r, _ = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t),
                                "topics": [DELEGATE_SET, T_TOPIC]}], tries=3, pool=ARCH)
    if r:
        for e in r:
            tp = e.get("topics") or []
            if len(tp) >= 3:
                delegates2.add("0x" + tp[2][-40:])
            else:
                d = e.get("data", "0x")[2:]
                if len(d) >= 64:
                    delegates2.add("0x" + d[24:64])
    f = t + 1
print(f"[5b] via topic2/data: {len(delegates2)} distinct delegates")
for d in sorted(delegates2):
    c, _ = rpc("eth_getCode", [d, "latest"])
    n, _ = rpc("eth_getTransactionCount", [d, "latest"])
    print(f"    {d} nonce={n} {cls_of(c)}")
