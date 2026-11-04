#!/usr/bin/env python3
"""Detail pass: classify ALL MOI senders in the window, flag Avantis-template
delegates and contract-wallet/agent desks, and check whether top movers are new."""
import json, subprocess, collections, sys

RPCS = ["https://base-rpc.publicnode.com", "https://mainnet.base.org"]
TRADING = "0x44914408af82bc9983bbb330e3578e1105e11d4e"
MOI_TOPIC = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
AVANTIS_TMPL = "0x92f8ab16f6322a11d9f629baf081094c22a3a362"


def rpc(method, params, url):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
    p = subprocess.run(["curl", "-s", "-m", "45", "-X", "POST", url,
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
            pass
    sys.exit("no rpc")


tip, url = head()
frm = tip - 2400
logs = rpc("eth_getLogs", [{"address": TRADING, "fromBlock": hex(frm), "toBlock": hex(tip)}], url).get("result", [])
print(f"head={tip} window={frm}..{tip} logs={len(logs)} rpc={url}")

moi = collections.Counter()
allt = collections.Counter()
for l in logs:
    t0 = l["topics"][0]
    if t0 == MOI_TOPIC and len(l["topics"]) > 1:
        moi["0x" + l["topics"][1][-40:]] += 1
        allt[l["transactionHash"]] += 1
print(f"MOI events={sum(moi.values())} distinct MOI txs={len(allt)} unique senders={len(moi)}")

classes = collections.Counter()
avantis_hits = []
contract_senders = []
rows = []
for s, c in moi.most_common():
    code = rpc("eth_getCode", [s, "latest"], url).get("result", "0x")
    nonce = int(rpc("eth_getTransactionCount", [s, "latest"], url).get("result", "0x0"), 16)
    bal = int(rpc("eth_getBalance", [s, "latest"], url).get("result", "0x0"), 16)
    if code.startswith("0xef0100"):
        tmpl = "0x" + code[8:48]
        cls = f"7702:{tmpl[:10]}"
        if tmpl == AVANTIS_TMPL:
            cls = "7702:AVANTIS-TEMPLATE"
            avantis_hits.append((s, c, nonce))
    elif len(code) > 4:
        cls = "CONTRACT"
        contract_senders.append((s, c, nonce, code[:12]))
    else:
        cls = "EOA"
    classes[cls] += 1
    rows.append((s, c, cls, nonce, bal))

print("\nSENDER CLASSES (unique MOI senders):")
for k, v in classes.most_common():
    print(f"  {k}: {v}")

print(f"\nAVANTIS-TEMPLATE DELEGATES: {len(avantis_hits)}")
for r in avantis_hits:
    print("  ", r)

print(f"\nCONTRACT-WALLET SENDERS: {len(contract_senders)}")
for r in contract_senders[:15]:
    print("  ", r)

print("\nTOP 25 MOI SENDERS (addr, moi, class, nonce, eth_bal):")
for s, c, cls, nonce, bal in rows[:25]:
    print(f"  {s} {c:4d} {cls:26s} nonce={nonce:<8d} {bal/1e18:.5f} ETH")
