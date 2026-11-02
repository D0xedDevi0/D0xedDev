#!/usr/bin/env python3
import json, subprocess, datetime
W = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
def jget(url):
    for _ in range(4):
        p = subprocess.run(["curl","-s","--max-time","25","-A","Mozilla/5.0",url],capture_output=True,text=True)
        try: return json.loads(p.stdout)
        except Exception: continue
    return None
def T(ts):
    return datetime.datetime.fromtimestamp(ts, datetime.UTC).strftime("%H:%M:%SZ")
b = jget(f"https://core.avantisfi.com/user-data?trader={W}")
pos = (b or {}).get("positions") or []
print("BOOK n=", len(pos))
for p in pos:
    print("  LIVE", "SHORT" if not p.get("buy") else "LONG", "coll", int(p["collateral"])/1e6,
          "pair", p["pairIndex"], "lev", int(p["leverage"])/1e10, "entry", int(p["openPrice"])/1e10,
          "opened", T(p["openedAt"]))
d = jget(f"https://api.avantisfi.com/v2/history/portfolio/top/{W}/40/1793500000")
pf = (d or {}).get("portfolio") or []
print("CLOSED rows", len(pf))
tot = 0.0
for row in sorted(pf, key=lambda r: ((r.get("event") or {}).get("args") or {}).get("t", {}).get("timestamp", 0)):
    a = ((row.get("event") or {}).get("args") or {}).get("t") or {}
    cl = ((row.get("event") or {}).get("args") or {}).get("price")
    o = a.get("timestamp")
    dur = None
    try:
        dur = int(datetime.datetime.fromisoformat(row["timeStamp"].replace("Z","+00:00")).timestamp()) - o
    except Exception:
        pass
    if a.get("pairIndex") == 21:
        tot += row.get("_grossPnl", 0)
    print(f"  {T(o) if o else '?'} -> {row.get('timeStamp')} | pair {a.get('pairIndex')} "
          f"{'LONG' if a.get('buy') else 'SHORT'} lev {a.get('leverage')} coll {a.get('initialPosToken')} "
          f"| {a.get('openPrice')} -> {cl} | dur {dur}s | gross {round(row.get('_grossPnl',0),2)} | net {round(row.get('_mapped_netPnl',0),2)}")
print("pair21 gross sum =", round(tot, 2))
print("grouped:", json.dumps(jget(f"https://api.avantisfi.com/v2/history/portfolio/profit-loss/{W}/grouped/2026-11-02")))
