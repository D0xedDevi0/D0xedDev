import json, subprocess
RPC="https://base-rpc.publicnode.com"
def rpc(m,p,tries=4):
    for _ in range(tries):
        r=subprocess.run(["curl","-s","--max-time","45","-A","Mozilla/5.0","-H","Content-Type: application/json","-X","POST","--data-binary",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}),RPC],capture_output=True,text=True)
        try:
            d=json.loads(r.stdout)
            if "result" in d or "error" in d: return d
        except Exception: pass
    return None
txs=["0x4a0d1760199b827bc2f9336e2e3f4c5d94d255aace05ab755e2788b50a140abc",
     "0x43aae88396a482e09ada97226ff4f279ae84b4e3d3e935dddf923b6264e53f8c"]
t0s=set()
for tx in txs:
    r=rpc("eth_getTransactionReceipt",[tx]); res=r["result"]
    for lg in res["logs"]:
        t0s.add(lg["topics"][0])
for t0 in sorted(t0s):
    p=subprocess.run(["curl","-s","--max-time","20","-A","Mozilla/5.0",f"https://www.4byte.directory/api/v1/event-signatures/?hex_signature={t0}"],capture_output=True,text=True)
    try:
        d=json.loads(p.stdout); res=d.get("results",[])
        names=[x["text_signature"] for x in res[:2]]
    except Exception: names=["?"]
    print(t0, "=>", names)
