#!/usr/bin/env python3
import json, urllib.request, time, sys, concurrent.futures as cf
RPC = "https://base-rpc.publicnode.com"
RAIL = "0x382ce8587624cfd426adb99970f583a666f67cbe"

def post(m, p, tries=4):
    for i in range(tries):
        try:
            r = urllib.request.Request(RPC, json.dumps({"jsonrpc": "2.0", "id": 1, "method": m, "params": p}).encode(),
                                       {"content-type": "application/json", "user-agent": "curl/8.5.0"})
            d = json.load(urllib.request.urlopen(r, timeout=60))
            if "result" in d:
                return d["result"]
        except Exception:
            pass
        time.sleep(1 + 1.5 * i)
    return None

h = int(post("eth_blockNumber", []), 16)
lo = h - int(sys.argv[1]) if len(sys.argv) > 1 else h - 600
print("head", h, "scanning", lo, "..", h, flush=True)

def one(n):
    d = post("eth_getBlockByNumber", [hex(n), True], tries=3)
    if not d:
        return (n, None, None)
    hits = [(t["hash"], t.get("to"), t.get("input", "")[:10]) for t in d["transactions"] if (t.get("from") or "").lower() == RAIL]
    return (n, hits, d.get("timestamp"))

found = []
done = 0
t0 = time.time()
with cf.ThreadPoolExecutor(24) as ex:
    for n, hits, ts in ex.map(one, range(lo, h + 1)):
        done += 1
        if hits:
            found.append((n, ts, hits))
            print("HIT blk", n, int(ts, 16) if ts else None, hits, flush=True)
        if done % 200 == 0:
            print(f"  ..{done}/{h-lo+1} elapsed {time.time()-t0:.0f}s", flush=True)
print("done", done, "hits", len(found), f"{time.time()-t0:.0f}s")
