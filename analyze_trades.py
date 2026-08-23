import json, subprocess

RPC = "https://mainnet.base.org"
ADDR = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
TOPIC = "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3"

def run(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return r.stdout

blk = run(f"cast block-number -r {RPC}").strip()
print("Current block:", blk)
B = int(blk)
fromb = B - 3000

out = run(f'cast logs --json --rpc-url {RPC} --from-block {fromb} --to-block {B} --address {ADDR} {TOPIC}')
try:
    logs = json.loads(out)
    entries = logs if isinstance(logs, list) else logs.get("result", [])
except Exception as e:
    print("parse err", e); entries=[]
print("MarketOrder events in last 3000 blocks:", len(entries))
for e in entries[:8]:
    topics = e.get("topics", [])
    trader = topics[1][-40:] if len(topics) > 1 else "?"
    h = e.get("transactionHash","")
    frm = "?"
    try:
        txinfo = run(f'cast tx {h} --rpc-url {RPC}')
        for line in txinfo.splitlines():
            if "from" in line and "0x" in line:
                frm = "0x" + line.split("0x")[1][:40]
                break
    except Exception:
        pass
    print(f"tx {h[:12]} trader=0x{trader} from={frm}")
