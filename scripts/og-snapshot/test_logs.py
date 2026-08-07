import requests, time
RPC="https://mainnet.base.org"; OLD="0x1a28785CbD22124007C49473912506cA420100ce".lower()
TOPIC="0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
cur=int(requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_blockNumber","params":[]},timeout=20).json()["result"],16)
print("cur",cur)
# test a 2000-block window ending now
fr=cur-2000; to=cur
r=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_getLogs","params":[{"address":OLD,"topics":[TOPIC],"fromBlock":hex(fr),"toBlock":hex(to)}]},timeout=25)
print("status ok:", "error" not in r.json(), "len:", len(r.json().get("result") or []))
print(r.text[:300])
# also test a fixed window around 36.7M
for lo in (36_000_000, 36_700_000, 37_000_000):
    r2=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_getLogs","params":[{"address":OLD,"topics":[TOPIC],"fromBlock":hex(lo),"toBlock":hex(lo+5000)}]},timeout=25)
    j2=r2.json(); res=j2.get("result")
    print(f"win {lo}: err={'error' in j2} len={len(res) if res else 'ERR'} ", (r2.text[:120] if 'error' in j2 else ""))
