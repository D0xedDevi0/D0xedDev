import json, subprocess

RPC = "https://mainnet.base.org"
ADDR = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
TOPIC = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"

def run(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return r.stdout

blk = int(run(f"cast block-number -r {RPC}").strip())
out = run(f'cast logs --json --rpc-url {RPC} --from-block {blk-3000} --to-block {blk} --address {ADDR} {TOPIC}')
entries = json.loads(out)
if not isinstance(entries,list): entries=entries.get("result",[])

# Decode data field: MarketOrderInitiated(id,trader,pairIndex,positionSizeUsdc,openPrice,leverage, ...)
# Data is 32-byte words after topics. Let's decode the raw data field (non-indexed params)
print("=== Decode raw data words for first 5 trades (trader=2a11d0b0) ===")
count=0
for e in entries:
    t=e.get("topics",[])
    if len(t)>1 and t[1].endswith("2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb"):
        data=e.get("data","0x")
        words=[data[i:i+64] for i in range(2,len(data)-1,64)] if len(data)>2 else []
        # pairIndex=word0, positionSizeUsdc=word1 typically
        if len(words)>=2:
            pairidx=int(words[0],16)
            pos=int(words[1],16)
            print(f"tx{e['transactionHash'][:10]} pairIndex={pairidx} posSizeUsdc_raw={pos}")
        count+=1
        if count>=6: break
print("total trades by 2a11d0b0 in window:", sum(1 for e in entries if len(e.get('topics',[]))>1 and e['topics'][1].endswith('2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb')))
