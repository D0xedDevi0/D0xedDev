#!/usr/bin/env python3
"""run#137 robustness probe: consecutive-hour check for the respecified trigger (b).
Hour-by-hour raw + non-dust 7702 share over 12h, plus share excluding the burst window
and the EOA cluster, plus newest-1h vs prior-hour prints for the two-run rule."""
import json, subprocess, collections, datetime

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
BURST_LO, BURST_HI = 53336000, 53339900   # ~15:30Z-16:40Z EOA burst window (from run#134)


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(method, params, tries=4):
    for i in range(tries):
        d = curl(RPC, {"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
        if d and ("result" in d or "error" in d):
            return d
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def chunked(addr, frm, to, topics=None):
    out, errs = [], 0
    f = frm
    while f <= to:
        t = min(f + 998, to)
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


def codeclass(a):
    cd = rpc("eth_getCode", [a, "latest"])
    code = (cd.get("result") or "") if cd else ""
    if code.startswith("0xef0100"):
        return "7702->0x" + code[8:48]
    if code == "0x":
        return "PURE_EOA"
    return "contract"


tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("TIP", tip, datetime.datetime.now(datetime.UTC).strftime("%H:%M UTC"))
moi, e = chunked(ROUTER, tip - 21600, tip, [MOI])
rows = []
for ev in moi:
    data = ev.get("data", "0x")[2:]
    w = [data[i:i + 64] for i in range(0, len(data), 64)]
    if len(w) < 12:
        continue
    coll = int(w[6], 16) / 1e6
    t1 = (ev.get("topics") or [None, None])[1]
    trader = "0x" + t1[-40:] if t1 else "?"
    rows.append((hx(ev["blockNumber"]), coll, trader))
print("MOI_12h", len(rows), "errors", e)
cls = {a: codeclass(a) for a in {r[2] for r in rows}}
ND = 5.0


def share(sub, label):
    if not sub:
        print(f"  {label}: n=0")
        return
    nd = [r for r in sub if r[1] > ND]
    n7 = len([r for r in sub if cls[r[2]].startswith("7702->")])
    nd7 = len([r for r in nd if cls[r[2]].startswith("7702->")])
    print(f"  {label}: n={len(sub):>4} raw7702={round(n7/len(sub)*100,1):>5}% "
          f"| nondust={len(nd):>4} nd7702={round(nd7/max(len(nd),1)*100,1):>5}%")


print("HOURLY (bucket 0h = newest 1800 blocks):")
for h in range(11, -1, -1):
    sub = [r for r in rows if (tip - r[0]) // 1800 == h]
    share(sub, f"{h}h ago")

print("SELECTED WINDOWS:")
for hrs in (1, 2, 3, 4, 6, 8, 12):
    share([r for r in rows if r[0] >= tip - hrs * 1800], f"last {hrs}h")
print("EXCLUDING the 15:30-16:40Z EOA burst window (blocks %d-%d):" % (BURST_LO, BURST_HI))
for hrs in (4, 6, 8, 12):
    sub = [r for r in rows if r[0] >= tip - hrs * 1800 and not (BURST_LO <= r[0] <= BURST_HI)]
    share(sub, f"last {hrs}h ex-burst")
print("EXCLUDING ALL pure-EOA 18.915x cluster wallets (0x29bd74e4/0xcdea5c53/0xf4144d5d):")
CL = {"0x29bd74e454fa5f589c26c739348fd39cd1a9a724", "0xcdea5c53911724e602c5c3557f313e14b7dbb31c",
      "0xf4144d5dba2f66140c7022b44dbbe20699be0fb0"}
for hrs in (4, 12):
    sub = [r for r in rows if r[0] >= tip - hrs * 1800 and r[2] not in CL]
    share(sub, f"last {hrs}h ex-cluster")
print("FLEET 0x0915deb3 MOI count by hour (re-arm check):")
for h in range(11, -1, -1):
    n = len([r for r in rows if r[2] == "0x0915deb3ad5b7ca1c7e8b4d4074463a82eac3421" and (tip - r[0]) // 1800 == h])
    print(f"   {h}h ago: {n}")

print("NEW SENDER INSPECTION 0x74b2cb121fc5b057dd66b582dfc263153263104b:")
cd = rpc("eth_getCode", ["0x74b2cb121fc5b057dd66b582dfc263153263104b", "latest"])
print("  code:", (cd or {}).get("result"))
ns = rpc("eth_getTransactionCount", ["0x74b2cb121fc5b057dd66b582dfc263153263104b", "latest"])
print("  nonce:", (ns or {}).get("result"), "=", hx((ns or {}).get("result")))
bal = rpc("eth_getBalance", ["0x74b2cb121fc5b057dd66b582dfc263153263104b", "latest"])
print("  eth balance wei:", (bal or {}).get("result"))
agg = collections.defaultdict(lambda: [0, 0.0, 0.0])
for blk, coll, tr in rows:
    a = agg[tr]
    a[0] += 1
    a[1] += coll
    a[2] = max(a[2], coll)
print("TOP 12h MOI SENDERS (count):")
for tr, a in sorted(agg.items(), key=lambda x: -x[1][0])[:12]:
    print(f"   {tr} n={a[0]:>4} sum={a[1]:>11,.2f} per_event={a[1]/a[0]:>8,.2f} max={a[2]:>9,.2f} {cls[tr]}")
fl = "0x0915deb3ad5b7ca1c7e8b4d4074463a82eac3421"
for hrs in (4, 12):
    sub = [r for r in rows if r[0] >= tip - hrs * 1800 and r[2] == fl]
    print(f"FLEET {hrs}h: n={len(sub)} sum={sum(r[1] for r in sub):,.2f} per_event={(sum(r[1] for r in sub)/max(len(sub),1)):,.2f}")
