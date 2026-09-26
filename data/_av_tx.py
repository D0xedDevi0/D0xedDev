#!/usr/bin/env python3
import json, subprocess, collections

RPC="https://mainnet.base.org"
def rpc(m,p):
    d=json.dumps({"jsonrpc":"2.0","method":m,"params":p,"id":1})
    out=subprocess.run(["curl","-s",RPC,"-X","POST","-H","Content-Type: application/json","-d",d],capture_output=True,text=True).stdout
    return json.loads(out)

# contract sender found in scan
target="0x13a65d56198860c6a3ed85d062e02dee8d810ad6"
fns = {k:v for tx in [rpc("eth_getTransactionByHash",[h]).get("result") for h in []] for k,v in []}

# Rebuild froms: use the raw log scan to find which tx target sent
# Simplest: fetch that sender's recent txs via API not available; instead check the one tx.
# Get the tx by scanning logs again is heavy. Instead: known from scan tx_block not stored by from.
# Pull tx hashes hitting router in last window we still have raw logs for (avlogs.json 300 blocks)
logs=json.load(open('/tmp/avlogs.json'))['result']
ths=set(l['transactionHash'] for l in logs)
sel=collections.Counter()
contract_found=False
for h in ths:
    tx=rpc("eth_getTransactionByHash",[h]).get("result")
    if not tx: continue
    frm=tx["from"].lower()
    inp=tx["input"]
    sel[inp[:10]]+=1
    if frm==target:
        contract_found=True
        print("TARGET TX", h, "block", int(tx["blockNumber"],16), "to", tx.get("to"))
        print("  input:", inp[:120])
        # decode selector
        print("  selector:", inp[:10])
print("--- router function selector heat (last 300 blk) ---")
for s,c in sel.most_common(15):
    print(c, s)
print("target contract sender seen in raw window:", contract_found)