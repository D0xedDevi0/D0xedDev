#!/usr/bin/env python3
"""run#85b: router window scan (chunked <=999) + whale trigger decode."""
import json, subprocess, collections, datetime, time

RPC = "https://base-rpc.publicnode.com"
TENDERLY = "https://base.gateway.tenderly.co"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
PREV_TIP = 53131924


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(method, params, url=RPC, tries=3):
    for _ in range(tries):
        d = curl(url, {"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
        if d and ("result" in d or "error" in d):
            return d
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def get_logs(url, frm, to):
    for _ in range(3):
        d = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(frm), "toBlock": hex(to)}], url)
        if d and "result" in d:
            return d["result"]
        if d and "error" in d:
            return ("ERR", str(d["error"])[:120])
    return None


tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("TIP", tip, "PREV_TIP", PREV_TIP)
span = tip - PREV_TIP + 1
all_logs = []
errs = []
frm = PREV_TIP - 1
while frm <= tip:
    to = min(frm + 998, tip)
    r = get_logs(RPC, frm, to)
    if r is None:
        time.sleep(1)
        r = get_logs(TENDERLY, frm, to)
    if r is None or isinstance(r, tuple):
        errs.append((frm, to, r))
    else:
        all_logs.extend(r)
    frm = to + 1

print(f"ROUTER_WINDOW {PREV_TIP-1}..{tip} ({span} blk) logs={len(all_logs)} per1k={round(len(all_logs)/span*1000,1)} errs={len(errs)}")
if errs:
    print("  errs sample", errs[:2])
c = collections.Counter(((e.get("topics") or []) + [None, None])[1] for e in all_logs)
bysig = collections.Counter((e.get("topics") or ["?"])[0] for e in all_logs)
print("BY_SIG:", json.dumps({k[:14]: v for k, v in bysig.most_common(14)}))
print("TOP_TRADERS (topic1):")
for t1, cnt in c.most_common(18):
    if t1:
        print("  ", "0x" + t1[-40:], cnt)

wev = [e for e in all_logs if len(e.get("topics") or []) > 1 and str(e["topics"][1]).lower().endswith(WHALE[2:].lower())]
print("WHALE_ROUTER_EVENTS", len(wev))
for e in wev:
    blk = hx(e["blockNumber"])
    data = e.get("data", "0x")[2:]
    words = [int(data[i:i+64], 16) for i in range(0, len(data), 64)]
    print("   blk", blk, "t0", e["topics"][0][:14], "words", words[:10], "tx", e["transactionHash"][:20])

# block timestamps for whale events
for e in wev:
    b = rpc("eth_getBlockByNumber", [e["blockNumber"], False])
    if b and "result" in b:
        ts = hx(b["result"]["timestamp"])
        print("   ts", datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime("%Y-%m-%d %H:%M:%SZ"))

# ---- whale full API (triggers) ----
p = subprocess.run(["curl", "-s", "--max-time", "30", "-A", "Mozilla/5.0",
                    f"https://core.avantisfi.com/user-data?trader={WHALE}"], capture_output=True, text=True)
try:
    d = json.loads(p.stdout)
    print("WHALE positions:", len(d.get("positions", [])), "limitOrders:", len(d.get("limitOrders", [])))
    for pt in d.get("positions", []):
        print("  POS pair", pt["pairIndex"], "idx", pt["index"], "buy", pt["buy"], "coll", int(pt["collateral"])/1e6,
              "lev", int(pt["leverage"])/1e10, "open", int(pt["openPrice"])/1e10, "liq", int(pt["liquidationPrice"])/1e10,
              "tp", int(pt["tp"])/1e10, "sl", int(pt["sl"])/1e10, "openedAt", pt["openedAt"])
        for tr in pt.get("priceTriggers", []):
            print("    TRIG", tr.get("entityId"), "type", tr.get("triggerType"), "orderType", tr.get("orderType"),
                  "price", int(tr["price"])/1e10, "signedAt", tr.get("signTimestamp"),
                  datetime.datetime.fromtimestamp(tr["signTimestamp"]/1000, datetime.UTC).strftime("%Y-%m-%d %H:%M:%SZ"),
                  "isGlobal", tr.get("isGlobal"), "nonce", tr.get("nonce"))
except Exception as ex:
    print("whale api parse fail", ex, p.stdout[:200])
