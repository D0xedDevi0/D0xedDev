#!/usr/bin/env python3
"""run#85: Avantis agent-activity monitor. Window = run#84 tip -> now."""
import json, subprocess, collections, datetime, sys

RPC = "https://base-rpc.publicnode.com"
TENDERLY = "https://base.gateway.tenderly.co"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
PREV_TIP = 53131924
NOW = datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M UTC")


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(method, params, url=RPC, tries=4):
    for i in range(tries):
        d = curl(url, {"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
        if d and ("result" in d or "error" in d):
            return d
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def logs(addr, frm, to, topic0=None, rub=None):
    params = {"address": addr, "fromBlock": hex(frm), "toBlock": hex(to)}
    if topic0:
        params["topics"] = [topic0]
    d = rpc("eth_getLogs", [params], rub or TENDERLY)
    if d is None:
        return None
    if "error" in d:
        return ("ERR", d["error"])
    if d.get("result") is None:
        return None
    return d["result"]


def api_get(url, tries=3):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "30", "-A", "Mozilla/5.0", url], capture_output=True, text=True)
        try:
            return json.loads(p.stdout)
        except Exception:
            continue
    return None


print(f"=== run#85 {NOW} ===")

tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("PREV_TIP", PREV_TIP, "TIP", tip, "delta", (tip - PREV_TIP) if tip else "?")

# ---------- 1. whale position (API, 2 polls) ----------
wh = {}
for i in range(2):
    d = api_get(f"https://core.avantisfi.com/user-data?trader={WHALE}")
    if d is not None:
        wh = d
        break
print("WHALE_API:", json.dumps(wh)[:1200])

# ---------- 2. router window ----------
if tip:
    r = logs(ROUTER, PREV_TIP - 1, tip)
    if isinstance(r, tuple):
        print("ROUTER ERR", r)
    elif r is None:
        print("ROUTER NULL/FALSE-ZERO")
    else:
        n = len(r)
        span = tip - PREV_TIP + 1
        print(f"ROUTER_WINDOW blocks {PREV_TIP-1}..{tip} ({span} blk) logs={n} per1k={round(n/span*1000,1)}")
        c = collections.Counter(((e.get("topics") or []) + [None, None])[1] for e in r)
        bysig = collections.Counter((e.get("topics") or ["?"])[0] for e in r)
        print("BY_SIG:", json.dumps({k: v for k, v in bysig.most_common(12)}))
        print("TOP_TRADERS:")
        for t1, cnt in c.most_common(20):
            if not t1:
                continue
            print("  ", "0x" + t1[-40:], cnt)

        # whale events in window
        wev = [e for e in r if len(e.get("topics") or []) > 1 and str(e["topics"][1]).lower().endswith(WHALE[2:].lower())]
        print("WHALE_ROUTER_EVENTS", len(wev))
        for e in wev:
            blk = hx(e["blockNumber"])
            print("   blk", blk, "topic0", e["topics"][0][:12], "tx", e["transactionHash"])
        # decode 0xdf4eefe4 collateral words for whale events
        for e in wev:
            data = e.get("data", "0x")[2:]
            words = [data[i:i+64] for i in range(0, len(data), 64)]
            print("   DATA_WORDS:", [int(w, 16) for w in words] if words else [])

# ---------- 3. whale USDC in/out ----------
if tip:
    win = min(4000, tip - PREV_TIP + 1)
    w_in = w_out = 0
    for i in range(0, win, 999):
        to = tip - i
        frm = max(to - 998, PREV_TIP - 1)
        for idx, lab in [(1, "in"), (2, "out")]:
            rr = logs(USDC, frm, to, topic0="0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef")
            if not rr or isinstance(rr, tuple):
                continue
            for e in rr:
                t = e.get("topics") or []
                if len(t) > idx and WHALE[2:].lower() in t[idx].lower():
                    if idx == 1:
                        w_in += 1
                    else:
                        w_out += 1
    print("WHALE_USDC_FLOWS in", w_in, "out", w_out)

# ---------- 4. newest 999 delegate census ----------
if tip:
    r = logs(ROUTER, tip - 998, tip)
    if r and not isinstance(r, tuple):
        c = collections.Counter(((e.get("topics") or []) + [None, None])[1] for e in r)
        print("TOP_SENDERS_1k:")
        for t1, cnt in c.most_common(14):
            if not t1:
                continue
            a = "0x" + t1[-40:]
            cd = rpc("eth_getCode", [a, "latest"])
            code = (cd.get("result") or "") if cd else ""
            if code.startswith("0xef0100"):
                info = "7702->0x" + code[8:48]
            elif code == "0x":
                info = "PURE_EOA"
            else:
                info = "contract len=%d" % ((len(code) - 2) // 2)
            print("  ", a, cnt, info)
    else:
        print("TOP_SENDERS_1k: none/err")

# ---------- 5. avantis global data ----------
d = api_get("https://data.avantisfi.com/v2/trading")
if d:
    print("AVANTIS_DATA keys:", list(d)[:10], json.dumps(d)[:600])
