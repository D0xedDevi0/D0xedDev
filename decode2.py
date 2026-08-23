import json, subprocess

RPC = "https://mainnet.base.org"
ADDR = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
TOPIC = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"

def run(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return r.stdout

# Full data of one event to see all words
blk = int(run(f"cast block-number -r {RPC}").strip())
out = run(f'cast logs --json --rpc-url {RPC} --from-block {blk-3000} --to-block {blk} --address {ADDR} {TOPIC}')
entries = json.loads(out)
if not isinstance(entries,list): entries=entries.get("result",[])
for e in entries:
    t=e.get("topics",[])
    if len(t)>1 and t[1].endswith("2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb"):
        print("full data:", e.get("data"))
        print("topics:", t)
        break

# Timestamps: get block timestamps of the big trader's txs
print("\n=== timestamps of 2a11d0b0 trades (last 6) ===")
cnt=0
for e in entries:
    t=e.get("topics",[])
    if len(t)>1 and t[1].endswith("2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb"):
        bn=e.get("blockNumber")
        ts=run(f"cast block {bn} --rpc-url {RPC} -f timestamp").strip()
        import datetime
        dt=datetime.datetime.utcfromtimestamp(int(ts,16)).strftime('%H:%M:%SZ')
        print(f"block {bn} time {dt} tx{e['transactionHash'][:10]}")
        cnt+=1
        if cnt>=8: break
