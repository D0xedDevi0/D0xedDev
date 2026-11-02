#!/usr/bin/env python3
"""run#156 deep: whale code class + full gold trade list + live position + price."""
import json, subprocess, datetime

RPC = "https://base-rpc.publicnode.com"
W = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"


def rpc(method, params, tries=4):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "40", "-A", "Mozilla/5.0",
                            "-H", "Content-Type: application/json", "-X", "POST",
                            "--data-binary", json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}),
                            RPC], capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
            if "result" in d or "error" in d:
                return d
        except Exception:
            pass
    return None


def jget(url):
    for _ in range(3):
        p = subprocess.run(["curl", "-s", "--max-time", "30", "-A", "Mozilla/5.0", url],
                           capture_output=True, text=True)
        try:
            return json.loads(p.stdout)
        except Exception:
            continue
    return None


def cls(a):
    cd = rpc("eth_getCode", [a, "latest"])
    code = (cd.get("result") or "") if cd else ""
    if code.startswith("0xef0100"):
        return "7702->0x" + code[8:48] + f"  (designator)", code
    if code in ("0x", ""):
        return "PURE_EOA", code
    return f"contract {len(code)//2-1} bytes", code


print("=== run#156 deep ===")
for a in [W, "0x736500afb3803221ddefd4265a2a387e76547475", "0xda7ee0e9cce51b4c7a149fc72ab1c22a951a0ae7",
          "0xe20ac91b6debe0d2ce7d0f5e1741b1cd2d79e0a1", "0xee57094cf4a7f6a2d8def0223118f4bb04207c6f",
          "0xc6222013951bf72629eac78e84643aed17a08297", "0xcf7ea9c2d8a9fc6c779cbfe88f077a28b8af1b3d"]:
    c, code = cls(a)
    print(f"  {a} {c}")

print("\n=== FULL /top (40) ===")
d = jget(f"https://api.avantisfi.com/v2/history/portfolio/top/{W}/40/1793500000")
pf = (d or {}).get("portfolio") or []
print("rows", len(pf))
for row in pf:
    a = ((row.get("event") or {}).get("args") or {}).get("t") or {}
    print(f"  {row.get('timeStamp')} | open {a.get('openPrice')} -> close {((row.get('event') or {}).get('args') or {}).get('price')} "
          f"| pair {a.get('pairIndex')} {'LONG' if a.get('buy') else 'SHORT'} | lev {a.get('leverage')} "
          f"| coll {a.get('initialPosToken')} | gross {round(row.get('_grossPnl',0),2)} | net {round(row.get('_mapped_netPnl',0),2)} "
          f"| sl {a.get('sl')} tp {a.get('tp')} | opents {a.get('timestamp')}")

print("\n=== grouped PL ===")
print(json.dumps(jget(f"https://api.avantisfi.com/v2/history/portfolio/profit-loss/{W}/grouped/2026-11-02"))[:600])

print("\n=== live book ===")
b = jget(f"https://core.avantisfi.com/user-data?trader={W}")
print(json.dumps(b)[:1200])

print("\n=== XAU price now (pair 21) ===")
d2 = jget("https://data.avantisfi.com/v2/trading")
if isinstance(d2, dict):
    pi = (d2.get("pairInfos") or {})
    v = pi.get("21") if isinstance(pi, dict) else None
    if v:
        print(json.dumps(v)[:900])
print("DONE")
