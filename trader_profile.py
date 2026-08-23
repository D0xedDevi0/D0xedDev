import json, subprocess
from collections import Counter

RPC = "https://mainnet.base.org"
ADDR = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
TOPIC = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"

def run(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return r.stdout

blk = int(run(f"cast block-number -r {RPC}").strip())
print("block:", blk)
for window,label in [(1500,"~50min"),(3000,"~1.7h"),(8000,"~4.4h")]:
    out = run(f'cast logs --json --rpc-url {RPC} --from-block {blk-window} --to-block {blk} --address {ADDR} {TOPIC}')
    try:
        entries = json.loads(out)
        if not isinstance(entries,list): entries=entries.get("result",[])
    except: entries=[]
    traders = Counter()
    froms = Counter()
    for e in entries:
        t = e.get("topics",[])
        if len(t)>1: traders[t[1][-40:]]+=1
        h=e.get("transactionHash","")
        txinfo = run(f'cast tx {h} --rpc-url {RPC}')
        for line in txinfo.splitlines():
            if "from" in line and "0x" in line:
                froms["0x"+line.split("0x")[1][:40]]+=1; break
    print(f"\n[{label}] last {window} blocks: {len(entries)} market orders")
    print("  top traders:", traders.most_common(5))
    print("  top from-addrs:", froms.most_common(5))
