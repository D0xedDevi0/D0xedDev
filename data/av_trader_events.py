#!/usr/bin/env python3
"""Router events for a specific trader (topics[1]) over a block range."""
import json, subprocess, sys, time

R = "https://base.gateway.tenderly.co"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
PAD = lambda a: "0x" + "0"*24 + a[2:].lower()


def rpc(method, params, tries=4):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
    for i in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "45", "-X", "POST", R,
                            "-H", "Content-Type: application/json", "-d", body],
                           capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
        except Exception:
            time.sleep(2); continue
        if "error" in d:
            print("ERR", d["error"], file=sys.stderr); time.sleep(2); continue
        return d.get("result")
    return None


def main(addr, frm, to, step=900):
    pad = PAD(addr)
    print(f"=== router events topic1={addr} {frm}-{to}")
    hits = []
    b = frm
    while b <= to:
        t = min(b + step - 1, to)
        res = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(b), "toBlock": hex(t),
                                   "topics": [None, pad]}])
        if res is None:
            print(f"  !! {b}-{t} FAILED", file=sys.stderr)
        else:
            if res:
                print(f"  {b}-{t}: {len(res)}")
            hits += res
        b += step
    print(f"TOTAL EVENTS: {len(hits)}")
    seen_sig = {}
    for l in hits:
        sig = l["topics"][0]
        seen_sig[sig] = seen_sig.get(sig, 0) + 1
    for s, c in seen_sig.items():
        print("  sig", s, c)
    json.dump(hits, open("/tmp/whale_hits.json", "w"))
    for l in hits:
        print(l["blockNumber"], int(l["blockNumber"], 16), l["transactionHash"][:20],
              l["topics"][0][:12], len(l["data"]), l["data"][:200])


if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]))
