import json, subprocess, datetime
RPC="https://base-rpc.publicnode.com"
ROUTER="0x44914408af82bC9983bbb330e3578E1105e11d4e"
W="0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
MOI="0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
XFER="0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
USDC="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
VAULT="0xe9fB8C70a2F0E1C8bE0e2c1A5fC4a3b4E1c7c8DD"  # placeholder, we'll discover
def rpc(m,p,tries=4):
    for _ in range(tries):
        r=subprocess.run(["curl","-s","--max-time","40","-H","Content-Type: application/json","-A","Mozilla/5.0","-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}),RPC],capture_output=True,text=True)
        try:
            d=json.loads(r.stdout)
            if "result" in d or "error" in d: return d
        except Exception: pass
    return None
print("WHALE CODE:", (rpc("eth_getCode",[W,"latest"]) or {}).get("result"))
tip=int(rpc("eth_blockNumber",[])["result"],16)
print("TIP",tip)
# all logs for whale on router in last 12h
logs=[]
f=tip-21600
while f<=tip:
    t=min(f+9000-1,tip)
    d=rpc("eth_getLogs",[{"address":ROUTER,"fromBlock":hex(f),"toBlock":hex(t),"topics":[MOI,"0x000000000000000000000000"+W[2:].lower()]}])
    if d and d.get("result") is not None: logs.extend(d["result"])
    f=t+1
print("WHALE MOI logs 12h:",len(logs))
for e in sorted(logs,key=lambda x:int(x["blockNumber"],16)):
    bn=int(e["blockNumber"],16)
    bt=rpc("eth_getBlockByNumber",[hex(bn),False])
    ts=datetime.datetime.fromtimestamp(int(bt["result"]["timestamp"],16),datetime.UTC).strftime("%Y-%m-%d %H:%M:%SZ") if bt and bt.get("result") else "?"
    data=e["data"][2:]; w=[data[i:i+64] for i in range(0,len(data),64)]
    print(f"  blk {bn} {ts} tx={e['transactionHash']} pair={int(w[0],16)} w1={int(w[1],16)} coll={int(w[6],16)/1e6:,.2f} lev={int(w[7],16)/1e10:g} price={int(w[11],16)/1e10:,.4f} nl={len(w)}")
# txs in the last hour by whale on router (any topic)
recent=[]
f=tip-3600
while f<=tip:
    t=min(f+1800-1,tip)
    d=rpc("eth_getLogs",[{"address":ROUTER,"fromBlock":hex(f),"toBlock":hex(t),"topics":[None,"0x000000000000000000000000"+W[2:].lower()]}])
    if d and d.get("result") is not None: recent.extend(d["result"])
    f=t+1
print("WHALE ROUTER any-topic last 1h:",len(recent))
for e in recent[:12]:
    print("   ",e["topics"][0][:18], e["transactionHash"])
# nonce + balance
print("NONCE:", int(rpc("eth_getTransactionCount",[W,"latest"])["result"],16))
print("ETH:", int(rpc("eth_getBalance",[W,"latest"])["result"],16)/1e18)
bd=rpc("eth_call",[{"to":USDC,"data":"0x70a08231"+"0"*24+W[2:].lower()},"latest"])
print("USDC:", int(bd["result"],16)/1e6 if bd and bd.get("result") else "?")
