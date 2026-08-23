import json, subprocess, datetime

RPC = "https://mainnet.base.org"
trader = "0x2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb"
def run(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return r.stdout

# 1. Does it have a name/ens label via its proxy owner? Check implementation registry.
# 2. How many total market orders has it placed in last ~4.4h?
ADDR="0x44914408af82bC9983bbb330e3578E1105e11d4e"
TOPIC="0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
blk=int(run(f"cast block-number -r {RPC}").strip())
out = run(f'cast logs --json --rpc-url {RPC} --from-block {blk-8000} --to-block {blk} --address {ADDR} {TOPIC}')
entries=json.loads(out)
if not isinstance(entries,list): entries=entries.get("result",[])
mine=[e for e in entries if len(e.get('topics',[]))>1 and e['topics'][1].endswith('2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb')]
print("2a11d0b0 market orders in last 4.4h:", len(mine))

# 3. Recent outbound tx count from this wallet in last 500 blocks (any interaction)
out2 = run(f'cast logs --json --rpc-url {RPC} --from-block {blk-500} --address {trader}')
try:
    logs2=json.loads(out2)
    if not isinstance(logs2,list): logs2=logs2.get("result",[])
    print("own logs last 500 blocks:", len(logs2))
except Exception as e:
    print("err", e)

# 4. Check the proxy: get owner from implementation 0xef0100... registry is hard; just report
print("impl code starts: 0xef0100 => ERC-7579 modular account (Coinbase Smart Wallet / agent framework)")
