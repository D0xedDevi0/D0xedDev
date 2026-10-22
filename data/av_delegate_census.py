#!/usr/bin/env python3
"""Delegate-class census: top router traders by event count -> eth_getCode impl."""
import json, subprocess, sys, time, collections

R = "https://base.gateway.tenderly.co"
R2 = "https://base-rpc.publicnode.com"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"


def rpc(method, params, rpc=R, tries=3):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
    for i in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "45", "-X", "POST", rpc,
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


def main(frm, to, top=15, step=900):
    cnt = collections.Counter()
    b = frm
    while b <= to:
        t = min(b + step - 1, to)
        res = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(b), "toBlock": hex(t)}])
        if res is None:
            print(f"!! {b}-{t} FAILED", file=sys.stderr)
        else:
            for l in res:
                if len(l["topics"]) > 1:
                    cnt["0x" + l["topics"][1][-40:]] += 1
        b += step
    print(f"total events {sum(cnt.values())}, uniq traders {len(cnt)}")
    for addr, c in cnt.most_common(top):
        code = rpc("eth_getCode", [addr, "latest"], rpc=R2) or ""
        if code == "0x":
            klass = "EOA"
        elif code.startswith("0xef0100"):
            klass = "7702->" + code[8:48]
        elif code.startswith("0x363d3d373d3d363d"):
            klass = "EIP-1167"
        else:
            klass = "CONTRACT:" + code[:20]
        print(f"  {c:>4} {addr} {klass}")


if __name__ == "__main__":
    main(int(sys.argv[1]), int(sys.argv[2]))
