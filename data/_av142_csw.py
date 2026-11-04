#!/usr/bin/env python3
"""run#142 CSW COHORT CENSUS (run#141 trigger c).
Question: how many Coinbase Smart Wallets (61-byte LibClone ERC-1967 proxy, impl
0x00000110dcdedc9581cb5ecb8467282f2926534d) are trading on the Veranta rail, and do
they share one delegate impl / one funder?
Pipeline: MOI logs (24h) -> distinct traders -> eth_getCode + ERC-1967 impl slot ->
CSW cohort -> single-pass DelegateSet census -> per-CSW delegate impl histogram.
"""
import json, subprocess, collections, datetime, time, sys

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
MOI = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
DS = "0xd15a2994a2be5b325d8cf542ec472b0d5ad99afd2a4ad83fccf716de4e4c2816"
DR = "0xe8514dd4be968431135580c26314ec35afafc8178268603f99625584960d9c16"
CSW_IMPL = "0x00000110dcdedc9581cb5ecb8467282f2926534d"
IMPL_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc"
CENSUS_FROM = 51100000  # run#141 used this floor for DelegateSet


def curl(payload, timeout=30):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), RPC],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(m, p, tries=4, pause=0.5):
    for _ in range(tries):
        d = curl({"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
        if d and ("result" in d or "error" in d):
            return d
        time.sleep(pause)
    return None


def hx(x):
    return int(x, 16) if isinstance(x, str) else x


def chunked(addr, frm, to, topics=None, step=9999):
    out, errs, ch = [], 0, 0
    f = frm
    while f <= to:
        t = min(f + step, to)
        params = {"address": addr, "fromBlock": hex(f), "toBlock": hex(t)}
        if topics:
            params["topics"] = topics
        d = rpc("eth_getLogs", [params])
        ch += 1
        if d is None or "error" in d or d.get("result") is None:
            errs += 1
        else:
            out.extend(d["result"])
        f = t + 1
    return out, errs, ch


def blkts(bn):
    d = rpc("eth_getBlockByNumber", [hex(bn), False])
    if d and d.get("result"):
        ts = hx(d["result"]["timestamp"])
        return datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime("%m-%d %H:%M:%SZ")
    return "?"


def codeclass(a):
    d = rpc("eth_getCode", [a, "latest"])
    code = (d.get("result") or "") if d else ""
    if code.startswith("0xef0100"):
        return "7702->0x" + code[8:48]
    if code == "0x":
        return "PURE_EOA"
    return "contract len=%d" % ((len(code) - 2) // 2)


tip = hx((rpc("eth_blockNumber", []) or {}).get("result"))
print("=== run#142 CSW COHORT CENSUS ===", flush=True)
print("tip", tip, flush=True)
now = int(time.time())
w_from = tip - 43200  # ~24h of blocks
moi, e1, _ = chunked(ROUTER, w_from, tip, [MOI])
print(f"MOI logs last 24h: {len(moi)} (errs {e1})", flush=True)

rows = []
for e in moi:
    data = e.get("data", "0x")[2:]
    w = [data[i:i + 64] for i in range(0, len(data), 64)]
    if len(w) < 12:
        continue
    coll = int(w[6], 16) / 1e6
    lev = int(w[7], 16) / 1e10
    t1 = (e.get("topics") or [None, None])[1]
    trader = "0x" + t1[-40:] if t1 else "?"
    rows.append((hx(e["blockNumber"]), trader, coll, int(w[0], 16), lev))

cnt = collections.Counter(r[1] for r in rows)
print(f"distinct traders in 24h MOI: {len(cnt)}", flush=True)

# --- classify every distinct trader; flag CSWs by proxy length + impl slot ---
csws = []
longcode = 0
for i, (a, n) in enumerate(cnt.most_common()):
    d = rpc("eth_getCode", [a, "latest"])
    code = (d.get("result") or "") if d else ""
    ln = (len(code) - 2) // 2
    if ln == 61:
        s = rpc("eth_getStorageAt", [a, IMPL_SLOT, "latest"])
        impl = ((s or {}).get("result") or "").lower()
        if impl.endswith(CSW_IMPL[2:]):
            csws.append(a)
            print(f"  [CSW] {a} n24h={n} impl={impl}", flush=True)
    elif ln > 61:
        longcode += 1
    if i % 40 == 0:
        print(f"   ...{i}/{len(cnt)} checked", flush=True)
    time.sleep(0.02)

print(f"\n*** CSW COHORT (61-byte proxy + CSW impl slot): {len(csws)} addresses ***", flush=True)
print("(other contract-class traders with larger code:", longcode, ")", flush=True)

agg = collections.defaultdict(lambda: [0, 0.0, 0.0, set(), set(), 0])
for blk, tr, coll, pair, lev in rows:
    a = agg[tr]
    a[0] += 1
    a[1] += coll
    a[2] = max(a[2], coll)
    a[3].add(pair)
    a[4].add(round(lev, 1))
    a[5] = max(a[5], blk)
tot24 = len(rows)
csw_events = sum(agg[c][0] for c in csws)
csw_coll = sum(agg[c][1] for c in csws)
print(f"CSW share of 24h MOI: {csw_events}/{tot24} = {round(csw_events/max(tot24,1)*100,1)}%  "
      f"collateral {csw_coll:,.2f} of {sum(r[2] for r in rows):,.2f}", flush=True)
for c in sorted(csws, key=lambda x: -agg[x][0]):
    a = agg[c]
    print(f"   {c} n24h={a[0]:>4} sum={a[1]:>10,.2f} max={a[2]:>9,.2f} lastblk={a[5]} "
          f"({blkts(a[5])}) pairs={sorted(a[3])[:10]} levs={sorted(a[4])[:8]}", flush=True)

# --- single-pass DelegateSet/Removed census (reuse run#141's proven 10k chunks) ---
print("\n--- DelegateSet/Removed census", CENSUS_FROM, "->", tip, "---", flush=True)
sets, rem = {}, {}
for topic, label, store in ((DS, "SET", sets), (DR, "REMOVED", rem)):
    ev, errs, ch = chunked(ROUTER, CENSUS_FROM, tip, [topic])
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
        store.setdefault(trader, {})[delegate] = hx(e["blockNumber"])
    print(f"{label}: events={len(ev)} chunks={ch} errs={errs} traders={len(store)}", flush=True)

print("\n--- CSW delegate sets ---", flush=True)
impl_hist = collections.Counter()
delegate_impl = {}
for c in sorted(csws, key=lambda x: -agg[x][0]):
    dm = sets.get(c, {})
    rm = rem.get(c, {})
    live = {d: b for d, b in dm.items() if d not in rm}
    line = []
    for d in sorted(live, key=lambda x: -live[x]):
        cc = delegate_impl.get(d) or codeclass(d)
        delegate_impl[d] = cc
        impl_hist[cc] += 1
        line.append(f"{d[:10]}({cc})")
    print(f"   {c} delegates_ever={len(dm)} removed={len(rm)} active={len(live)}", flush=True)
    print(f"      {' '.join(line) if line else '(none)'}", flush=True)

print("\n--- delegate code-class histogram across CSW cohort ---", flush=True)
for cc, n in impl_hist.most_common():
    print(f"   {cc}: {n}", flush=True)

# --- do the non-CSW top traders share the same delegate impl? (context) ---
print("\n--- shared delegate impl across ALL traders with delegates (top) ---", flush=True)
global_hist = collections.Counter()
traders_with_deleg = 0
for tr, dm in sets.items():
    rm = rem.get(tr, {})
    live = [d for d in dm if d not in rm]
    if not live:
        continue
    traders_with_deleg += 1
    for d in live:
        cc = delegate_impl.get(d) or codeclass(d)
        delegate_impl[d] = cc
        global_hist[cc] += 1
print(f"traders with >=1 live delegate: {traders_with_deleg}", flush=True)
for cc, n in global_hist.most_common(12):
    print(f"   {cc}: {n}", flush=True)
print("DONE", flush=True)
