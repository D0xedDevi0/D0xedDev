#!/usr/bin/env python3
import json, subprocess, sys

RPC = "https://base-rpc.publicnode.com"
LOGRPC = "https://base.gateway.tenderly.co"
ROUTER = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
RAIL = "0x382ce8587624cfd426adb99970f583a666f67cbe"
DEOA = "0x63fa0a1dcbcc27c99a224131f3509b141e82b526"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"

def rpc(url, method, params, timeout=40):
    payload = json.dumps({"jsonrpc":"2.0","id":1,"method":method,"params":params})
    for _ in range(3):
        p = subprocess.run(["curl","-s","--max-time",str(timeout),"-H","Content-Type: application/json",
                            "-A","Mozilla/5.0","-X","POST","--data-binary",payload,url],
                           capture_output=True, text=True)
        try:
            d = json.loads(p.stdout)
            if "result" in d or "error" in d:
                return d
        except Exception:
            pass
    return None

def hexint(x):
    return int(x,16) if isinstance(x,str) else x

def logs(addr, frm, to, topic0=None):
    params = {"address":addr,"fromBlock":hex(frm),"toBlock":hex(to)}
    if topic0: params["topics"]=[topic0]
    d = rpc(LOGRPC, "eth_getLogs", [params])
    if d is None: return None
    if "error" in d: return ("ERR", d["error"])
    if d.get("result") is None: return None   # false-zero trap
    return d["result"]

tip = rpc(RPC,"eth_blockNumber",[])
tip = hexint(tip["result"]) if tip else None
print("TIP", tip)

# --- nonces / code / balances
for name,a in [("RAIL",RAIL),("WHALE",WHALE),("DEOA",DEOA)]:
    n = rpc(RPC,"eth_getTransactionCount",[a,"latest"])
    c = rpc(RPC,"eth_getCode",[a,"latest"])
    print(name, a, "nonce", hexint(n["result"]) if n and "result" in n else "?", "code", (c.get("result") or "")[:20] if c else "?")

# USDC balanceOf for whale + rail
def balance_of(addr, token=USDC):
    data = "0x70a08231" + addr[2:].rjust(64,"0")
    d = rpc(RPC,"eth_call",[{"to":token,"data":data},"latest"])
    if d and "result" in d:
        return int(d["result"],16)
    return None
for name,a in [("RAIL",RAIL),("WHALE",WHALE),("DEOA",DEOA)]:
    print(name,"USDC", balance_of(a))

# --- router volume: 4 x 999 blocks
if tip:
    tot=0; traders=set()
    for i in range(4):
        to = tip - i*999
        frm = to-998
        r = logs(ROUTER, frm, to)
        if r is None:
            print("VOL chunk",frm,to,"NULL/FALSE-ZERO"); continue
        if isinstance(r,tuple):
            print("VOL ERR",r); continue
        tot += len(r)
        for e in r:
            t = e.get("topics") or []
            if len(t)>1: traders.add(t[1])
    print("ROUTER_VOL", tot, "per1k", round(tot/3996*1000,1), "uniq_traders", len(traders))

# --- whale flows (USDC in/out via topic1/topic2) + whale as router topic1
if tip:
    w_in=w_out=0; r_ev=0
    for i in range(4):
        to = tip - i*999; frm = to-998
        for topic_idx,label in [(1,"in"),(2,"out")]:
            r = logs(USDC, frm, to, topic0="0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef")
            if r is None or isinstance(r,tuple): continue
            for e in r:
                t=e.get("topics") or []
                if len(t)>topic_idx and WHALE.lower() in t[topic_idx].lower():
                    if topic_idx==1: w_in+=1
                    else: w_out+=1
        r = logs(ROUTER, frm, to, topic0=None)
        if r and not isinstance(r,tuple):
            for e in r:
                t=e.get("topics") or []
                if len(t)>1 and t[1].lower().endswith(WHALE[2:].lower()):
                    r_ev+=1
    print("WHALE_FLOWS in",w_in,"out",w_out,"router_as_trader",r_ev)

# --- delegate impl census: sample top senders in 1x999 window
if tip:
    to=tip; frm=to-998
    r = logs(ROUTER, frm, to)
    if r and not isinstance(r,tuple):
        from collections import Counter
        c = Counter(((e.get("topics") or []) + [None,None])[1] for e in r)
        print("TOP_SENDERS_1k:")
        for t1,cnt in c.most_common(16):
            if not t1: continue
            addr = "0x"+t1[-40:]
            code = rpc(RPC,"eth_getCode",[addr,"latest"])
            code = (code.get("result") or "") if code else ""
            impl = ""
            if code.startswith("0xef0100"):
                impl = "7702->0x"+code[8:48]
            elif code.startswith("0x363d3d373d3d363d"):
                impl = "minimalproxy len=%d"%((len(code)-2)//2)
            elif code == "0x":
                impl = "PURE_EOA"
            else:
                impl = "contract len=%d"%((len(code)-2)//2)
            print(" ", addr, cnt, impl)
    else:
        print("TOP_SENDERS_1k: none/none-err")
