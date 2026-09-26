import subprocess, json, collections

RPC = "https://mainnet.base.org"
TRADING = "0x44914408af82bC9983bbb330e3578E1105e11d4e"

bn = int(subprocess.run(["cast","block-number","-r",RPC],capture_output=True,text=True).stdout.strip())
frm = bn-1500
out = subprocess.run(["cast","logs","--from-block",str(frm),"--to-block",str(bn),
                      "--address",TRADING,"-r",RPC,"--json"],capture_output=True,text=True).stdout
logs = json.loads(out)
print(f"block={bn} range={frm}-{bn} logs={len(logs)}")
txs = {l["transactionHash"] for l in logs}
print("distinct txs:", len(txs))
topic_counts = collections.Counter(l["topics"][0] for l in logs)
print("topics:", topic_counts.most_common(5))
send = collections.Counter()
for l in logs:
    if len(l["topics"])>1:
        a = "0x"+l["topics"][1][-40:]
        send[a]+=1
print("top senders:")
for a,c in send.most_common(12):
    code = subprocess.run(["cast","code",a,"-r",RPC],capture_output=True,text=True).stdout.strip()
    kind = "EOA" if code in ("0x","0x0") else ("7702" if code.startswith("0xef01") else "CONTRACT")
    print(f"  {a} {c} {kind} {code[:40]}")
