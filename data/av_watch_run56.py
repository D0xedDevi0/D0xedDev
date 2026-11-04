#!/usr/bin/env python3
"""Whale / agent USDC ledger + router log scan on Base via tenderly public RPC."""
import json, subprocess, sys, time

R = "https://base.gateway.tenderly.co"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
PAD = lambda a: "0x" + "0"*24 + a[2:].lower()
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"


def rpc(method, params, rpc=R, tries=3):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
    for i in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "40", "-X", "POST", rpc,
                            "-H", "Content-Type: application/json", "-d", body],
                           capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
        except Exception:
            time.sleep(2); continue
        if "error" in d:
            if i == tries - 1:
                print("ERROR", method, d["error"], file=sys.stderr)
            time.sleep(2); continue
        return d.get("result")
    return None


def ledger(frm, to, addr, label):
    print(f"=== USDC transfers {label} {addr} ({frm}-{to})")
    step = 1000
    b = frm
    out = set()
    while b <= to:
        t = min(b + step - 1, to)
        for topics in ([TRANSFER, PAD(addr)], [TRANSFER, None, PAD(addr)]):
            res = rpc("eth_getLogs", [{"address": USDC, "fromBlock": hex(b), "toBlock": hex(t),
                                       "topics": topics}])
            if res is None:
                print(f"  !! window {b}-{t} FAILED"); continue
            for l in res:
                blk = int(l["blockNumber"], 16)
                val = int(l["data"], 16) / 1e6
                f = "0x" + l["topics"][1][-40:]; t2 = "0x" + l["topics"][2][-40:]
                out.add((blk, val, f, t2))
        b += step
    for blk, val, f, t2 in sorted(out):
        d = "OUT" if f.lower() == addr.lower() else "IN "
        print(f"  {blk} {d} {val:>15,.2f} {f[:12]} -> {t2[:12]}")
    if not out:
        print("  (no USDC events)")
    return sorted(out)


def router_logs(frm, to, step=900):
    print(f"=== router logs {frm}-{to}")
    total = 0; seen = set(); senders = {}
    b = frm
    while b <= to:
        t = min(b + step - 1, to)
        res = rpc("eth_getLogs", [{"address": ROUTER, "fromBlock": hex(b), "toBlock": hex(t)}])
        if res is None:
            print(f"  !! window {b}-{t} FAILED"); b += step; continue
        total += len(res)
        for l in res:
            if len(l["topics"]) > 1:
                seen.add(l["topics"][1])
        print(f"  {b}-{t}: {len(res)}")
        b += step
    span = to - frm + 1
    print(f"  TOTAL {total} logs / {span} blk = {total/span*1000:.0f} per 1k ; uniq trader topics1 = {len(seen)}")
    return seen


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "ledger":
        ledger(int(sys.argv[2]), int(sys.argv[3]),
               sys.argv[4] if len(sys.argv) > 4 else WHALE,
               sys.argv[5] if len(sys.argv) > 5 else "whale")
    elif cmd == "router":
        router_logs(int(sys.argv[2]), int(sys.argv[3]))
