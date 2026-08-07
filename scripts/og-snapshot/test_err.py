import requests
RPC="https://mainnet.base.org"; OLD="0x1a28785CbD22124007C49473912506cA420100ce".lower()
TOPIC="0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
for lo in (36_000_000, 36_700_000, 37_000_000, 43_000_000):
    r=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_getLogs","params":[{"address":OLD,"topics":[TOPIC],"fromBlock":hex(lo),"toBlock":hex(lo+2000)}]},timeout=25)
    j=r.json()
    print(f"win {lo}: {'ERR '+str(j['error']) if 'error' in j else 'OK len='+str(len(j.get('result') or []))}")
