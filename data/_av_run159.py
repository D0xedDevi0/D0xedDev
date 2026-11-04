#!/usr/bin/env python3
"""run#159 Veranta/Avantis agent-activity monitor.
Window: run#157 close (~18:09Z) -> now. Focus: whale 0xa0EFAf3b gold loop evolution
+ standing triggers. Triggers to clear: margin pull >=200K, THIRD pair beyond 21/116,
fresh single open >=1M, realized close >=+100K, MOI>=50K from a DIFFERENT wallet."""
import json, subprocess, datetime, collections

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
VAULT = "0xe9fB8C70F0c1e5e6ABbB0C0b1E1e1e1e1e348DD".lower()
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
FROM = 53430249  # run#158 close ~20:08Z
NOW = datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M UTC")


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(method, params, tries=4, url=RPC):
    for _ in range(tries):
        d = curl(url, {"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
        if d and ("result" in d or "error" in d):
            return d
    return None


def jget(url, tries=3):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "30", "-A", "Mozilla/5.0", url],
                           capture_output=True, text=True)
        try:
            return json.loads(p.stdout)
        except Exception:
            continue
    return None


def hx(x):
    return int(x, 16)


TS = {}


def ts(bn):
    if bn in TS:
        return TS[bn]
    d = rpc("eth_getBlockByNumber", [hex(bn), False])
    if d and d.get("result"):
        v = datetime.datetime.fromtimestamp(hx(d["result"]["timestamp"]), datetime.UTC).strftime("%m-%d %H:%M:%SZ")
    else:
        v = "?"
    TS[bn] = v
    return v


print("=== run#159", NOW, "===")
tip = hx(rpc("eth_blockNumber", [])["result"])
print("TIP", tip, ts(tip))

# ---------- 1) WHALE TRADE HISTORY ----------
print("\n=== WHALE /top (60) ===")
d = jget(f"https://api.avantisfi.com/v2/history/portfolio/top/{WHALE}/60/1793400000")
pf = (d or {}).get("portfolio") or []


def pt(x):
    if isinstance(x, (int, float)):
        return int(x)
    if not x:
        return 0
    try:
        return int(datetime.datetime.fromisoformat(str(x).replace("Z", "+00:00")).timestamp())
    except Exception:
        return 0


print("rows", len(pf))
rows = []
for row in pf:
    ev = (row.get("event") or {})
    a = (ev.get("args") or {}).get("t") or {}
    rows.append({
        "ts": pt(row.get("timeStamp")),
        "open": a.get("openPrice"), "close": (ev.get("args") or {}).get("price"),
        "pair": a.get("pairIndex"), "buy": a.get("buy"), "lev": a.get("leverage"),
        "coll": a.get("initialPosToken"), "gross": row.get("_grossPnl"),
        "net": row.get("_mapped_netPnl"), "sl": a.get("sl"), "tp": a.get("tp"),
        "opents": int(a.get("timestamp") or 0) or None,
    })
rows.sort(key=lambda r: r["ts"] or 0)
for r in rows[-25:]:
    t = datetime.datetime.fromtimestamp(r["ts"], datetime.UTC).strftime("%m-%d %H:%M:%SZ") if r["ts"] else "?"
    o = datetime.datetime.fromtimestamp(r["opents"], datetime.UTC).strftime("%H:%M:%SZ") if r["opents"] else "?"
    print(f"  close {t} (open {o}) pair{r['pair']} {'LONG ' if r['buy'] else 'SHORT'} lev{r['lev']} "
          f"coll {r['coll']} {r['open']}->{r['close']} gross {round(r['gross'] or 0,2):>10} net {round(r['net'] or 0,2):>10}")

# trades CLOSED after 18:00Z today
cut = datetime.datetime(2026, 11, 2, 20, 0, tzinfo=datetime.UTC).timestamp()
recent = [r for r in rows if (r["ts"] or 0) >= cut]
print(f"\n--- trades closed since 20:00Z: {len(recent)} ---")
tot_gross = tot_net = tot_coll = 0.0
holds = []
pairs = collections.Counter()
for r in recent:
    t = datetime.datetime.fromtimestamp(r["ts"], datetime.UTC).strftime("%H:%M:%SZ")
    o = datetime.datetime.fromtimestamp(r["opents"], datetime.UTC).strftime("%H:%M:%SZ") if r["opents"] else "?"
    hold = (r["ts"] - (r["opents"] or r["ts"]))
    holds.append(hold)
    pairs[r["pair"]] += 1
    tot_gross += r["gross"] or 0
    tot_net += r["net"] or 0
    tot_coll += r["coll"] or 0
    print(f"  {o} -> {t}  {hold:>7}s  pair{r['pair']} {'LONG' if r['buy'] else 'SHORT'} lev{r['lev']} "
          f"coll {r['coll']:,.2f} {r['open']}->{r['close']} gross {r['gross']:+,.2f} net {r['net']:+,.2f} sl={r['sl']} tp={r['tp']}")
if holds:
    print(f"  TOTALS: coll cycled {tot_coll:,.2f} | gross {tot_gross:+,.2f} | net {tot_net:+,.2f} | avg hold {sum(holds)/len(holds):.0f}s | pairs {dict(pairs)}")
else:
    print("  no trades closed in window")

print("\n=== grouped PL (today) ===")
print(json.dumps(jget(f"https://api.avantisfi.com/v2/history/portfolio/profit-loss/{WHALE}/grouped/2026-11-02"))[:1200])

# ---------- 2) LIVE BOOK ----------
print("\n=== WHALE live book (2 reads, 25s apart) ===")
for i in range(2):
    b = jget(f"https://core.avantisfi.com/user-data?trader={WHALE}")
    if isinstance(b, dict):
        pos = b.get("positions", [])
        print(f"read{i}: positions={len(pos)}")
        for p in pos:
            print("   POS", json.dumps({k: p.get(k) for k in
                  ("pairIndex", "index", "buy", "collateral", "leverage", "openPrice", "sl", "tp", "openedAt")}))
            try:
                print("     openedAt UTC:", datetime.datetime.fromtimestamp(int(p["openedAt"]), datetime.UTC).strftime("%H:%M:%SZ"))
            except Exception:
                pass
    else:
        print(f"read{i}: failed", str(b)[:120])
    if i == 0:
        subprocess.run(["sleep", "25"])

# ---------- 3) ROUTER WINDOW ----------
print(f"\n=== ROUTER logs window {FROM} -> {tip} ===")
alllogs = []
f = FROM
while f <= tip:
    t = min(f + 9000, tip)
    d = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(f), "toBlock": hex(t)}])
    if d and d.get("result"):
        alllogs.extend(d["result"])
    else:
        print("  chunk err", f, t)
    f = t + 1
print("router logs:", len(alllogs))
topics = collections.Counter(e["topics"][0] for e in alllogs)
for k, v in topics.most_common(12):
    print(f"  topic0 {k} x{v}")
tx_hits = collections.Counter(e["transactionHash"] for e in alllogs)
print("distinct txs:", len(tx_hits))
wl = WHALE.lower()
whalelogs = [e for e in alllogs if any(wl[2:] in (t or "").lower() for t in e["topics"][1:])]
print("\nwhale-topic router logs in window:", len(whalelogs))
for e in whalelogs:
    print("  blk", e["blockNumber"], ts(hx(e["blockNumber"])), "t0", e["topics"][0][:12], "tx", e["transactionHash"][:14])

# USDC legs to/from whale
print("\n=== USDC legs (whale) in window ===")
ut = []
f = FROM
while f <= tip:
    t = min(f + 9000, tip)
    d = rpc("eth_getLogs", [{"address": USDC, "fromBlock": hex(f), "toBlock": hex(t), "topics": [XFER, None, "0x" + wl[2:].rjust(64, "0")]}])
    if d and d.get("result"):
        ut.extend(d["result"])
    f = t + 1
print("in-legs:", len(ut))
for e in ut:
    amt = int(e["data"], 16) / 1e6
    print("  blk", e["blockNumber"], ts(hx(e["blockNumber"])), "from", "0x" + e["topics"][1][-40:], f"{amt:,.2f} USDC")
print("DONE")
