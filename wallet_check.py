import json, subprocess

RPC = "https://mainnet.base.org"
ADDR = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
TOPIC = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"

def run(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return r.stdout

blk = int(run(f"cast block-number -r {RPC}").strip())

# Focus on the dominant trader wallet - is it a smart account?
trader = "0x2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb"
code = run(f"cast code {trader} --rpc-url {RPC}").strip()
print("recurring trader has code:", bool(code and code!="0x"), "len", len(code))
print("impl prefix:", code[:20] if code else "-")

# Check the from-factory wallet 0x382ce858 (50 orders over 4.4h)
f = "0x382ce8587624CfD426aDB99970f583A666F67Cbe"
fc = run(f"cast code {f} --rpc-url {RPC}").strip()
print("from 0x382ce858... is contract:", bool(fc and fc!="0x"))

# Look at total USD volume of the big trader - need position size. Decode MarketOrderInitiated data
# Grab one event and decode. Let's fetch the tx receipt logs raw data
out = run(f'cast logs --json --rpc-url {RPC} --from-block {blk-1500} --to-block {blk} --address {ADDR} {TOPIC}')
entries = json.loads(out)
if not isinstance(entries,list): entries=entries.get("result",[])
print("\nSample event data (raw) for first trade:")
for e in entries[:3]:
    print(" data:", e.get("data","")[:120])
    print(" topics:", [t[:18] for t in e.get("topics",[])])
