#!/usr/bin/env python3
import json, subprocess, collections, sys

RPC = "https://mainnet.base.org"
ADDR = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WIN = 1500

def rpc(method, params):
    d = json.dumps({"jsonrpc":"2.0","method":method,"params":params,"id":1})
    out = subprocess.run(["curl","-s",RPC,"-X","POST","-H","Content-Type: application/json","-d",d],
                         capture_output=True,text=True).stdout
    try:
        return json.loads(out)
    except Exception:
        return {}

tip = int(rpc("eth_blockNumber",[])["result"],16)
start = tip - WIN
logs = []
f = start
while f <= tip:
    t = min(f+999, tip)
    j = rpc("eth_getLogs",[{"fromBlock":hex(f),"toBlock":hex(t),"address":ADDR}])
    if "error" in j:
        t = min(f+299, tip)
        j = rpc("eth_getLogs",[{"fromBlock":hex(f),"toBlock":hex(t),"address":ADDR}])
    logs += j.get("result",[]) or []
    f = t+1

print(f"tip={tip} window=[{start},{tip}] blocks={tip-start+1} logs={len(logs)}", file=sys.stderr)
txs = collections.Counter(l["transactionHash"] for l in logs)
print(f"distinct_txs={len(txs)}", file=sys.stderr)
tc = collections.Counter(l["topics"][0] for l in logs)
for t,c in tc.most_common(10):
    print(f"  topic0 {t[:14]} x{c}", file=sys.stderr)

# traders from topic1 (orders carry trader in topic1)
traders = collections.Counter()
for l in logs:
    if len(l["topics"]) > 1:
        traders[l["topics"][1][-40:].lower()] += 1
print("distinct_topic1=", len(traders), file=sys.stderr)

def code(a):
    return rpc("eth_getCode",[a,"latest"]).get("result","0x")

# senders of the txs
senders = collections.Counter()
sample = list(txs)[:200]
for h in sample:
    r = rpc("eth_getTransactionByHash",[h]).get("result")
    if r:
        senders[r["from"].lower()] += 1
print(f"senders_from_{len(sample)}_txs={len(senders)}", file=sys.stderr)

out = {"tip":tip, "window":[start,tip], "logs":len(logs), "distinct_txs":len(txs),
       "topic0":[[t,c] for t,c in tc.most_common(10)], "traders":traders.most_common(15),
       "senders":senders.most_common(15), "codes":{}}
for a,_ in traders.most_common(12):
    out["codes"]["T:"+a] = code(a)
for a,_ in senders.most_common(10):
    out["codes"]["S:"+a] = code(a)
json.dump(out, open("/opt/data/D0XEDDEV/data/.av_0600_scan.json","w"), indent=1)
print("=== top traders (topic1) ===")
for a,c in traders.most_common(12):
    cd = out["codes"]["T:"+a]
    print(f"  {a} n={c} code={'CONTRACT('+str(len(cd)//2-1)+')' if cd and cd!='0x' else 'EOA'}")
print("=== top senders ===")
for a,c in senders.most_common(10):
    cd = out["codes"]["S:"+a]
    print(f"  {a} n={c} code={'CONTRACT('+str(len(cd)//2-1)+')' if cd and cd!='0x' else 'EOA'}")
