#!/usr/bin/env python3
"""run#93b: fleet-share precision + whale leg timeline."""
import json, subprocess, collections

RPC = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
FLEET_IMPL = "5af42746a8af42d8a4708df238c53f1f71abf0e0"
KNOWN_8 = ["0x0915deb3ad5b7ca1c7e8b4d4074463a82eac3421",
           "0x7032223c02a92d36c6da93c3d4fef41c38f7494c",
           "0x6aeea90d8e4bd8148188d649f313eb2d897d5667",
           "0x2320039f33693c6e1a13fda67777de4529d6dfeb",
           "0x96723856426abc5c6704f90253a8a721456a4ca1",
           "0x796994c45e5e6afa256c44f13351ff74854d49f2",
           "0x469bd1180575d7ddb580ffc153558646a4c51763",
           "0xa0efaf3bd26934bda4cb36430632e7266111d9dc"]
FROM, TO = 53163846, 53167390


def curl(url, payload, timeout=45):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-H", "Content-Type: application/json",
                        "-A", "Mozilla/5.0", "-X", "POST", "--data-binary", json.dumps(payload), url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(m, p, tries=4):
    for _ in range(tries):
        d = curl(RPC, {"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
        if d and ("result" in d or "error" in d):
            return d
    return None


def hx(x):
    return int(x, 16)


def chunked(addr, frm, to, topics=None):
    out = []
    f = frm
    while f <= to:
        t = min(f + 998, to)
        params = {"address": addr, "fromBlock": hex(f), "toBlock": hex(t)}
        if topics:
            params["topics"] = topics
        d = rpc("eth_getLogs", [params])
        if d and d.get("result"):
            out.extend(d["result"])
        f = t + 1
    return out


r = chunked(ROUTER, FROM, TO)
tot = len(r)
c = collections.Counter()
for e in r:
    t1 = ((e.get("topics") or []) + [None, None])[1]
    if t1:
        c["0x" + t1[-40:]] += 1
known = sum(c[a] for a in KNOWN_8)
print(f"WINDOW logs={tot} KNOWN8_share={known} ({round(known/tot*100,1)}%)")
for a in KNOWN_8:
    print("   ", a, c[a])
# top sender share
top, cnt = c.most_common(1)[0]
print("TOP1", top, cnt, round(cnt/tot*100, 1), "%")
# fleet share in the most recent 998 blocks
r1k = chunked(ROUTER, TO - 997, TO)
c1 = collections.Counter()
for e in r1k:
    t1 = ((e.get("topics") or []) + [None, None])[1]
    if t1:
        c1["0x" + t1[-40:]] += 1
k1 = sum(c1[a] for a in KNOWN_8)
print(f"LAST998 logs={len(r1k)} KNOWN8_share={k1} ({round(k1/len(r1k)*100,1)}%) ; TOP1 {c1.most_common(1)}")
# 0xd405295b present?
print("SIG d405295b count:", sum(1 for e in r if e["topics"][0].startswith("0xd405295b")))
