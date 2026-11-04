import json, subprocess, collections, sys, time
RPC = "https://mainnet.base.org"
ADDR = "0x44914408af82bC9983bbb330e3578E1105e11d4e"

def sh(args, timeout=40):
    r = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
    return r.stdout

bn = int(sh(["cast","block-number","-r",RPC]).strip())
to_b = bn
from_b = bn - 400
print(f"blocks {from_b}-{to_b}")
out = sh(["cast","logs","--from-block",str(from_b),"--to-block",str(to_b),"--address",ADDR,"--json","-r",RPC], timeout=120)
try:
    logs = json.loads(out)
except Exception as e:
    print("PARSE ERR", e, out[:300]); sys.exit()
print("logs:", len(logs))
txs = list(dict.fromkeys(e.get("transactionHash") for e in logs if e.get("transactionHash")))
print("unique txns:", len(txs))
sigs = collections.Counter(e.get("topics",[None])[0] for e in logs)
for s,c in sigs.most_common(10):
    print("  sig", s, c)
senders = collections.Counter()
for th in txs[:70]:
    try:
        d = json.loads(sh(["cast","tx",th,"--json","-r",RPC], timeout=25))
        senders[d.get("from")] += 1
    except Exception:
        pass
print("senders sampled:", sum(senders.values()), "unique:", len(senders))
smart = 0
for a,c in senders.most_common(30):
    code = sh(["cast","code",a,"-r",RPC], timeout=25).strip()
    sz = 0
    if code and not code.startswith("0x0") and "error" not in code.lower():
        sz = (len(code)-2)//2
    if sz > 0:
        smart += 1
    print(f"  {a} txs={c} codesize={sz}")
print("SMART-ACCOUNT senders:", smart)
