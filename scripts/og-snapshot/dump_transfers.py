#!/usr/bin/env python3
"""Dump raw Transfer logs for OLD DEVIO across full active window -> inspect."""
import requests, time, json
from collections import defaultdict

RPC="https://mainnet.base.org"
OLD="0x1a28785CbD22124007C49473912506cA420100ce".lower()
TOPIC="0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"

def block_num(): return int(requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_blockNumber","params":[]},timeout=20).json()["result"],16)
def get_logs(fr,to):
    for a in range(6):
        try:
            r=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_getLogs","params":[{"address":OLD,"topics":[TOPIC],"fromBlock":hex(fr),"toBlock":hex(to)}]},timeout=25)
            j=r.json()
            if "error" in j:
                if j["error"].get("code") in (-32016,-32005,-32000,-32603): time.sleep(2.5*(a+1)); continue
                return None
            return j.get("result") or []
        except Exception: time.sleep(2.5*(a+1))
    return None

def hexi(h): return int(h,16)
cur=block_num()
# scan from deploy-2000 to current in 4000-block chunks
start=42723727-2000
end=cur
logs=[]
b=start
while b<=end:
    e=min(b+4000,end)
    res=get_logs(b,e)
    if res is None: time.sleep(4); continue
    logs.extend(res); b=e+1
print("TOTAL_TRANSFERS",len(logs))
rows=[]
for l in logs:
    frm="0x"+l["topics"][1][26:]; to="0x"+l["topics"][2][26:]; v=hexi(l["data"])
    rows.append((int(l.get("blockNumber","0x0"),16), frm.lower(), to.lower(), v))
rows.sort()
# print compact
for blk,f,t,v in rows:
    print(f"blk {blk}: {f[:10]}.. -> {t[:10]}.. amount={v:,}")
# net balances (raw)
bal=defaultdict(int)
for _,f,t,v in rows:
    if f!="0x0000000000000000000000000000000000000000": bal[f]-=v
    bal[t]+=v
bal={a:v for a,v in bal.items() if v>0}
print("NET HOLDERS:",len(bal))
sup=sum(bal.values())
print(f"SUM NET (raw): {sup:,}  = {sup/1e18:,.2f} DEVIO")
for a,v in sorted(bal.items(),key=lambda x:-x[1]):
    print(f"  {a}: {v/1e18:,.2f} DEVIO")
json.dump(rows,open("raw_transfers.json","w"))
print("wrote raw_transfers.json")
