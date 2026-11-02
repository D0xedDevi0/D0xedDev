#!/usr/bin/env python3
"""run#150 probe: pair symbols + funder check for the fresh EOA cohort in the window."""
import json, subprocess

RPC = "https://base-rpc.publicnode.com"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
TIP = 53401368
CHUNK = 20000

NEW = ["0xc76ae989951431ddd5b7833babea491444bbd808",
       "0x9a8158c5a81a9ba31c3b1065f7884fecd45de291",
       "0x8e44ed0127a793dae5983c6e798a681af5b7c6f7",
       "0x8a9c9498f758398364897541ca38640b791fb84c",
       "0x471801ab22320f594318ceca39d0946fa6dc4ef9",
       "0x85c2a81bfa76b4d5f0b4e27eaa6a40ce95071162",
       "0xfb4fa532984110fcb9dd920b05e90c10661ed3a5",
       "0x954caef2a8af3440009cf743d58ef5f8d3e865d0",
       "0x7c4e8cdee3f6a4a3704528b4cf706b4d4c811cf5",
       "0x6cc70ecaf7165e80894ab6cd67313b0aea6b8f39"]


def curl(url, timeout=40):
    p = subprocess.run(["curl", "-s", "--max-time", str(timeout), "-A", "Mozilla/5.0", url],
                       capture_output=True, text=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return None


def rpc(method, params, tries=4):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "40", "-H", "Content-Type: application/json",
                            "-A", "Mozilla/5.0", "-X", "POST", "--data-binary",
                            json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}),
                            RPC], capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
            if "result" in d or "error" in d:
                return d
        except Exception:
            continue
    return None


def hx(x):
    return int(x, 16)


# ---- pair map ----
data = curl("https://data.avantisfi.com/v2/trading")
pr = (data or {}).get("pairInfos") or (data or {}).get("data", {}).get("pairInfos") or {}
if not pr and isinstance(data, dict):
    for k, v in data.items():
        if isinstance(v, dict) and "pairInfos" in v:
            pr = v["pairInfos"]
print("pairInfos keys:", list((data or {}).keys())[:8])
want = {11, 12, 13, 14, 15, 17, 18, 20, 21, 78, 79, 82, 115, 116, 117, 118, 119, 0, 1, 2}
sym = {}
for pi, v in pr.items():
    try:
        idx = int(pi)
    except Exception:
        continue
    try:
        s = v["feed"]["attributes"]["symbol"]
    except Exception:
        s = "?"
    if idx in want:
        sym[idx] = s
print("PAIR SYMBOLS:", json.dumps(sym, indent=0))

# ---- funders ----
print("\n=== FUNDER/EARLIEST-INBOUND (USDC) ===")
for w in NEW:
    topic = "0x000000000000000000000000" + w[2:].lower()
    logs = []
    errs = 0
    f = TIP - 40 * CHUNK
    while f <= TIP:
        t = min(f + CHUNK - 1, TIP)
        d = rpc("eth_getLogs", [{"address": USDC, "fromBlock": hex(f), "toBlock": hex(t),
                                 "topics": [XFER, None, topic]}])
        if d and d.get("result"):
            logs.extend(d["result"])
        elif d and "result" not in d:
            errs += 1
        f = t + 1
    logs.sort(key=lambda e: hx(e["blockNumber"]))
    bal = rpc("eth_getBalance", [w, "latest"])
    eth = hx(bal["result"]) / 1e18 if bal and bal.get("result") else 0
    nonce = rpc("eth_getTransactionCount", [w, "latest"])
    nc = hx(nonce["result"]) if nonce and nonce.get("result") else 0
    if logs:
        froms = {}
        for e in logs:
            fr = "0x" + e["topics"][1][-40:]
            froms[fr] = froms.get(fr, 0) + 1
        first = logs[0]
        famt = int(first["data"], 16) / 1e6
        ffrom = "0x" + first["topics"][1][-40:]
        print(f"{w} nonce={nc} eth={eth:.6f} n_in={len(logs)} errs={errs}")
        print(f"    first_inbound blk={hx(first['blockNumber'])} amt={famt:,.2f} from={ffrom}")
        tops = sorted(froms.items(), key=lambda x: -x[1])[:4]
        print(f"    funding clusters: {tops}")
    else:
        print(f"{w} nonce={nc} eth={eth:.6f} n_in=0 errs={errs} (no USDC-in in 40-window lookback)")
print("DONE")
