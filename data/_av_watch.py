#!/usr/bin/env python3
import json, subprocess, collections, sys

RPC = "https://mainnet.base.org"
ADDR = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
CHUNK = 1500

def rpc(method, params):
    d = json.dumps({"jsonrpc":"2.0","method":method,"params":params,"id":1})
    out = subprocess.run(["curl","-s",RPC,"-X","POST","-H","Content-Type: application/json","-d",d],
                         capture_output=True,text=True).stdout
    return json.loads(out)

def bn():
    return int(rpc("eth_blockNumber",[] )["result"],16)

def get_logs(f,t):
    out = subprocess.run(["curl","-s",RPC,"-X","POST","-H","Content-Type: application/json","-d",
        json.dumps({"jsonrpc":"2.0","method":"eth_getLogs","params":[{ "fromBlock":hex(f),"toBlock":hex(t),"address":ADDR}],"id":1}),
        ],capture_output=True,text=True).stdout
    j = json.loads(out)
    if "error" in j:
        return None
    return j["result"]

tip = bn()
# window: last ~2200 blocks
start = tip - 2200
logs = []
f = start
while f <= tip:
    t = min(f+CHUNK-1, tip)
    res = get_logs(f,t)
    if res is None:
        # shrink
        t = min(f+500, tip)
        res = get_logs(f,t) or []
    logs += res
    f = t+1

print(f"tip={tip} window=[{start},{tip}] blocks={tip-start+1} total_logs={len(logs)}", file=sys.stderr)

txs = collections.Counter(l["transactionHash"] for l in logs)
tx_list = list(txs)
print(f"distinct txs: {len(tx_list)}", file=sys.stderr)

# topic0 heat
tc = collections.Counter(l["topics"][0] for l in logs)
print("topic heat:", file=sys.stderr)
for t,c in tc.most_common(12):
    print("  ",c, t[:20], file=sys.stderr)

# for each tx, get from + blockNumber + input size via eth_getTransactionByHash (batch)
def get_tx(h):
    return rpc("eth_getTransactionByHash",[h])

# gather froms
froms = {}
for h in tx_list:
    tx = get_tx(h)
    if not tx or "result" not in tx or not tx["result"]:
        continue
    r = tx["result"]
    froms[h] = {"from": r["from"].lower(), "block": int(r["blockNumber"],16), "input": r["input"], "to": r.get("to")}

unq_from = collections.Counter(v["from"] for v in froms.values())

# check code for distinct froms
def get_code(a):
    return rpc("eth_getCode",[a,"latest"])["result"]

results = []
for a,cnt in unq_from.most_common():
    code = get_code(a)
    is_contract = code and code != "0x"
    results.append({"addr":a,"txs":cnt,"is_contract":is_contract,"codelen":len(code)//2-1 if is_contract else 0})

# sort: contracts first, by tx count
results.sort(key=lambda r:(-r["is_contract"],-r["txs"]))

json.dump({"tip":tip,"window":[start,tip],"results":results,"tx_block":{h:v["block"] for h,v in froms.items()}},
          open("/opt/data/D0XEDDEV/data/.av_watch_scan.json","w"), indent=1)

print("=== CONTRACT (smart-wallet) senders ===")
for r in results:
    if r["is_contract"]:
        print(f"  {r['addr']}  txs={r['txs']}  codelen={r['codelen']}")
print("=== top EOA senders ===")
eoa=[r for r in results if not r["is_contract"]][:15]
for r in eoa:
    print(f"  {r['addr']}  txs={r['txs']}")