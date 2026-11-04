#!/usr/bin/env python3
"""Fast Avantis (Veranta) Trading-contract window scan via raw eth_getLogs.
No per-tx fetches: counts bucketed logs, pulls sender from topic1 where indexed.
"""
import json, urllib.request, sys, collections

RPCS = ["https://base-rpc.publicnode.com", "https://mainnet.base.org"]
TRADING = "0x44914408af82bc9983bbb330e3578e1105e11d4e"
# MOI = market-open intent class seen historically as the dominant event
MOI_TOPIC = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
DELEGATION_TEMPLATE = "0x92f8ab16f6322a11d9f629baf081094c22a3a362"
AGENT_RAIL = "0x382ce8587624cfd426adb99970f583a666f67cbe"


import subprocess


def rpc(method, params, url):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
    p = subprocess.run(
        ["curl", "-s", "-m", "45", "-X", "POST", url,
         "-H", "Content-Type: application/json", "-d", body],
        capture_output=True, text=True)
    return json.loads(p.stdout)


def head():
    for u in RPCS:
        try:
            r = rpc("eth_blockNumber", [], u)
            if "result" in r:
                return int(r["result"], 16), u
        except Exception:
            continue
    raise SystemExit("no RPC")


VERBOSE = True


def get_logs(url, frm, to):
    last = None
    for _ in range(4):
        try:
            r = rpc("eth_getLogs", [{"address": TRADING, "fromBlock": hex(frm), "toBlock": hex(to)}], url)
            if "result" in r:
                return r["result"]
            last = r.get("error")
        except Exception as e:
            last = str(e)
    if VERBOSE:
        print(f"  ! getLogs {frm}..{to} failed: {str(last)[:90]}", file=sys.stderr)
    return []


tip, url = head()
W = 2400
frm = tip - W
print(f"head={tip} rpc={url} window={frm}..{tip} ({W} blocks)")
logs = get_logs(url, frm, tip)
print("logs_in_window:", len(logs))

topic0 = collections.Counter()
moi_senders = collections.Counter()
for l in logs:
    t0 = l["topics"][0]
    topic0[t0] += 1
    if t0 == MOI_TOPIC and len(l["topics"]) > 1:
        moi_senders["0x" + l["topics"][1][-40:]] += 1

# 400-block buckets, newest -> oldest
print("\nBUCKETS (newest->older) tot/moi  [per 1000blk normalized]")
B = 400
for i in range(6):
    hi = tip - i * B
    lo = hi - B
    bl = get_logs(url, lo, hi)
    tot = len(bl)
    moi = sum(1 for l in bl if l["topics"][0] == MOI_TOPIC)
    print(f"  {lo}..{hi}: tot={tot:4d} moi={moi:4d}  norm_tot={tot*1000//B:4d} norm_moi={moi*1000//B:4d}")

print("\nTOPIC MIX (window):")
for t, c in topic0.most_common(12):
    print(f"  {t[:12]} {c}")

# MOI sender class: EIP-7702 delegated accounts have code 0xef0100 + template
print(f"\nMOI unique senders: {len(moi_senders)}")
print("top MOI senders:")
for s, c in moi_senders.most_common(12):
    try:
        code = rpc("eth_getCode", [s, "latest"], url).get("result", "0x")
    except Exception:
        code = "0x"
    tag = ""
    if code.startswith("0xef0100"):
        tmpl = "0x" + code[8:48]
        tag = f"7702->{tmpl[:10]}" + (" AVANTIS-TEMPLATE" if tmpl == DELEGATION_TEMPLATE else "")
    elif len(code) > 4:
        tag = "CONTRACT"
    print(f"  {s} moi={c} {tag}")

print("\nAGENT-RAIL", AGENT_RAIL)
print("  nonce:", int(rpc("eth_getTransactionCount", [AGENT_RAIL, "latest"], url)["result"], 16))
code = rpc("eth_getCode", [AGENT_RAIL, "latest"], url)["result"]
print("  code:", code[:50])
print("  balance_wei:", int(rpc("eth_getBalance", [AGENT_RAIL, "latest"], url)["result"], 16))
print("  DELEGATION_TEMPLATE:", DELEGATION_TEMPLATE)
