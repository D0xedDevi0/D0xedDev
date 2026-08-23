import json, subprocess, datetime

RPC = "https://mainnet.base.org"
def run(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return r.stdout

now_blk = run(f"cast block-number -r {RPC}").strip()
now_ts = run(f"cast block {now_blk} --rpc-url {RPC} -f timestamp").strip()
now_dt = datetime.datetime.fromtimestamp(int(now_ts,16), datetime.timezone.utc)
print("Current Base time (UTC):", now_dt.strftime('%Y-%m-%d %H:%M:%SZ'))

# How recent was the last trade by the recurring smart account?
ADDR="0x44914408af82bC9983bbb330e3578E1105e11d4e"
TOPIC="0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"
blk=int(now_blk,16)
out = run(f'cast logs --json --rpc-url {RPC} --from-block {blk-1500} --to-block {blk} --address {ADDR} {TOPIC}')
entries=json.loads(out)
if not isinstance(entries,list): entries=entries.get("result",[])
# all trades in last 1500 blocks with timestamps
recs=[]
for e in entries:
    t=e.get("topics",[])
    trader = t[1][-40:] if len(t)>1 else "?"
    bn=int(e["blockNumber"],16)
    ts=run(f"cast block {bn} --rpc-url {RPC} -f timestamp").strip()
    dt=datetime.datetime.fromtimestamp(int(ts,16), datetime.timezone.utc)
    recs.append((dt, trader, e["transactionHash"][:10]))
recs.sort(reverse=True)
print("total market orders last ~50min:", len(recs))
print("newest 5:", [(r[0].strftime('%H:%M:%SZ'), '0x'+r[1][:6], r[2]) for r in recs[:5]])
# distinct traders in last 50min
from collections import Counter
tc=Counter(r[1] for r in recs)
print("distinct traders:", len(tc))
print("top:", [( '0x'+k[:8], v) for k,v in tc.most_common(6)])
