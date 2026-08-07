#!/usr/bin/env python3
"""Find OLD DEVIO deploy block via timestamp binary search (eth_getBlockByNumber — free, not rate-limited).
Then scan the active window (deploy-2k .. deploy+300k) for all Transfer logs and report holders."""
import requests, time, sys
from collections import defaultdict

RPC="https://mainnet.base.org"
OLD="0x1a28785CbD22124007C49473912506cA420100ce".lower()
TOPIC="0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
ADMIN="0x23129c0472172D75bEd1e6dd061301796760Ecd9".lower()

def block_ts(b):
    for a in range(5):
        try:
            r=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_getBlockByNumber","params":[hex(b),False]},timeout=20)
            j=r.json()
            if "error" in j:
                time.sleep(1.5*(a+1)); continue
            return int(j["result"]["timestamp"],16)
        except Exception:
            time.sleep(1.5*(a+1))
    raise RuntimeError("block_ts fail")

def block_num():
    return int(requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_blockNumber","params":[]},timeout=20).json()["result"],16)

def get_logs(fr,to):
    for a in range(6):
        try:
            r=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_getLogs","params":[{"address":OLD,"topics":[TOPIC],"fromBlock":hex(fr),"toBlock":hex(to)}]},timeout=25)
            j=r.json()
            if "error" in j:
                if j["error"].get("code") in (-32016,-32005,-32000,-32603): time.sleep(2.5*(a+1)); continue
                return None
            return j.get("result") or []
        except Exception:
            time.sleep(2.5*(a+1))
    return None

def hexi(h): return int(h,16)

cur=block_num()
# binary search block where timestamp crosses deploy date 2026-02-28 00:00 UTC
target=int(time.mktime(time.strptime("2026-02-28T00:00:00","%Y-%m-%dT%H:%M:%S")))
lo,hi=40_000_000,45_000_000
while lo<hi:
    mid=(lo+hi)//2
    ts=block_ts(mid)
    if ts<target: lo=mid+1
    else: hi=mid
deploy=lo
print("DEPLOY_BLOCK",deploy,"ts",block_ts(deploy),file=sys.stderr)

# scan active window
start=max(0,deploy-2000)
end=deploy+300_000
logs=[]
b=start
while b<=end:
    e=min(b+4000,end)
    res=get_logs(b,e)
    if res is None:
        print("throttle at",b,"sleep4",file=sys.stderr); time.sleep(4); continue
    logs.extend(res)
    b=e+1
print("TOTAL_TRANSFERS",len(logs),file=sys.stderr)

def dec(l):
    frm="0x"+l["topics"][1][26:]; to="0x"+l["topics"][2][26:]; v=hexi(l["data"])
    return frm.lower(),to.lower(),v

bal=defaultdict(int)
for l in logs:
    f,t,v=dec(l)
    if f!="0x0000000000000000000000000000000000000000": bal[f]-=v
    bal[t]+=v
bal={a:v for a,v in bal.items() if v>0}
print("HOLDERS",len(bal),file=sys.stderr)
admin=bal.get(ADMIN,0)
og={a:v for a,v in bal.items() if a!=ADMIN}
print("ADMIN_BAL",admin,file=sys.stderr)
print("OG_HOLDERS",len(og),file=sys.stderr)
# save compact
import json
out={"deployBlock":deploy,"deployTs":block_ts(deploy),"totalTransfers":len(logs),
     "holders":len(bal),"adminBal":admin,"ogHolders":len(og),
     "balances":{a:str(v) for a,v in bal.items()}}
json.dump(out,open("holder_scan.json","w"),indent=1)
print("wrote holder_scan.json",file=sys.stderr)
print("SAMPLE (first 5 non-admin):")
for a in list(og)[:5]:
    print(f"  {a}: {og[a]:,}")
