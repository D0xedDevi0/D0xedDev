#!/usr/bin/env python3
"""run#154 lev-14.6 cluster follow-up: earliest USDC funder per wallet."""
import json, subprocess, collections

RPC = "https://base-rpc.publicnode.com"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
XFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
WALLETS = {
 "0x85e07c06ef1108053304642d686b58bc11ed369d","0x52e499617ff1ef62b05b31edf01679c3e8c6fcc5",
 "0x2a67653c91f397cd7e6a48885be283a637a380bd","0x6b5ced07c8c041325d511f6b43373304c25f14e3",
 "0x905621494acfd3da07ec482a612bac7757769ebb","0x86767e02333b1efa7420c42edaf7ed7d26bb8247",
 "0xeda96db64f2981471918280ad51b05979fc8f2bf","0xc7a1a3121e5861375a0a341fb046dd8a92af51f1",
}
def rpc(method, params, tries=3):
    for _ in range(tries):
        p = subprocess.run(["curl","-s","--max-time","40","-A","Mozilla/5.0","-H","Content-Type: application/json",
                            "-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":method,"params":params}),RPC],
                           capture_output=True,text=True)
        try:
            d=json.loads(p.stdout)
            if "result" in d or "error" in d: return d
        except Exception: pass
    return None

tip = int(rpc("eth_blockNumber",[])["result"],16)
start = tip - 250000
print("tip",tip,"scan from",start,"chunk=9000")
funders = collections.Counter()
for w in sorted(WALLETS):
    outs=[]
    f=start
    while f<=tip:
        t=min(f+8999,tip)
        d=rpc("eth_getLogs",[{"address":USDC,"fromBlock":hex(f),"toBlock":hex(t),
                              "topics":[XFER,None,"0x000000000000000000000000"+w[2:]]}])
        if d and d.get("result"): outs.extend(d["result"])
        f=t+1
    outs.sort(key=lambda e:int(e["blockNumber"],16))
    if not outs:
        print(f"{w} no USDC IN in 250k blocks")
        continue
    e=outs[0]
    amt=int(e["data"][2:],16)/1e6
    frm="0x"+e["topics"][1][-40:]
    funders[frm]+=1
    print(f"{w} first_in blk {int(e['blockNumber'],16)} {amt:,.2f} from {frm}  (n_in={len(outs)})")
print("FUNDER COUNTS:", funders.most_common())
