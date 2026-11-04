#!/usr/bin/env python3
"""run#146b: trigger (j) delegate-side test.
Gather recent DelegateSet/DelegateRemoved delegates (~30k blocks) and check each
delegate's account code: does ANY delegate point at Veranta's own delegationTemplate
0x92f8ab16...?  Also count designators."""
import json, subprocess, collections, time

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
DS = "0xd15a2994a2be5b325d8cf542ec472b0d5ad99afd2a4ad83fccf716de4e4c2816"
DR = "0xe8514dd4be968431135580c26314ec35afafc8178268603f99625584960d9c16"
TEMPLATE = "92f8ab16f6322a11d9f629baf081094c22a3a362"


def rpc(m, p, tries=4, pause=0.4):
    for _ in range(tries):
        pr = subprocess.run(["curl", "-s", "--max-time", "30", "-H", "Content-Type: application/json",
                             "-A", "Mozilla/5.0", "-X", "POST", "--data-binary",
                             json.dumps({"jsonrpc": "2.0", "id": 1, "method": m, "params": p}), RPC],
                            capture_output=True, text=True)
        try:
            d = json.loads(pr.stdout)
            if "result" in d or "error" in d:
                return d
        except Exception:
            pass
        time.sleep(pause)
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def chunked(addr, frm, to, topics=None, step=9999):
    out, errs = [], 0
    f = frm
    while f <= to:
        t = min(f + step, to)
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
frm = tip - 30000
print("=== run#146b delegate-template test  tip", tip, "window", frm, "->", tip, "===", flush=True)

delegates, traders = {}, {}
for topic, label in ((DS, "SET"), (DR, "REMOVED")):
    ev, errs = chunked(ROUTER, frm, tip, [topic])
    print(f"{label}: events={len(ev)} errs={errs}", flush=True)
    for e in ev:
        tp = e.get("topics") or []
        if len(tp) >= 3:
            trader = "0x" + tp[1][-40:]
            delegate = "0x" + tp[2][-40:]
        else:
            d = e.get("data", "0x")[2:]
            if len(d) < 128:
                continue
            trader = "0x" + d[24:64]
            delegate = "0x" + d[88:128]
        if label == "SET":
            delegates[delegate] = delegates.get(delegate, 0) + 1
            traders[trader] = traders.get(trader, 0) + 1
        else:
            delegates.pop(delegate, None)

print(f"distinct delegates in window: {len(delegates)}  distinct traders: {len(traders)}", flush=True)

hist = collections.Counter()
templ_hits = []
for i, a in enumerate(delegates):
    d = rpc("eth_getCode", [a, "latest"])
    code = ((d or {}).get("result") or "")
    if code.startswith("0xef0100"):
        des = code[8:48].lower()
        cc = "7702->0x" + des
        if des == TEMPLATE:
            templ_hits.append(a)
    elif code == "0x":
        cc = "PURE_EOA"
    else:
        cc = "contract len=%d" % ((len(code) - 2) // 2)
    hist[cc] += 1
    time.sleep(0.02)

print("\nDELEGATE designator histogram (window):", flush=True)
for k, v in hist.most_common(20):
    print(f"   {k}: {v}", flush=True)
print(f"\n*** delegates pointing at Veranta's own template {TEMPLATE}: {len(templ_hits)} ***", flush=True)
for a in templ_hits[:20]:
    print("   ", a, flush=True)

# also: is the template used by any *trader* seen here?
tt = []
for a in list(traders)[:200]:
    d = rpc("eth_getCode", [a, "latest"])
    code = ((d or {}).get("result") or "")
    if code.startswith("0xef0100") and code[8:48].lower() == TEMPLATE:
        tt.append(a)
print(f"*** traders (of {min(len(traders),200)} sampled) on the template: {len(tt)} ***", flush=True)
print("DONE", flush=True)
