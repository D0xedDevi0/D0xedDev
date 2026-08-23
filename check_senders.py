#!/usr/bin/env python3
import json, subprocess, sys
# take recent trade txs from /tmp/avl_logs.json and inspect senders
data=json.load(open('/tmp/avl_logs.json','r'))
logs=data if isinstance(data,list) else data.get('result',[])
TRADE='0xdf4eefe4'
maxb=max(int(l.get('blockNumber','0x0'),16) for l in logs)
# last ~2h = 3600 blocks
cutoff=maxb-3600
sel=[l for l in logs if int(l.get('blockNumber','0x0'),16)>=cutoff and (l.get('topics') or [''])[0].startswith(TRADE)]
txs=list(sorted(set(l.get('transactionHash') for l in sel)))[:60]
sender_count={}
data_map={}
for h in txs:
    out=subprocess.run(['cast','tx',h,'-r','https://mainnet.base.org','--json'],capture_output=True,text=True).stdout
    try:
        td=json.loads(out)
        frm=td.get('from'); val=int(td.get('value','0x0'),16)
        data_map.setdefault(frm,[]).append(val)
        sender_count[frm]=sender_count.get(frm,0)+1
    except Exception:
        pass
print("unique senders (last ~2h trade txs sampled):", len(sender_count))
# check code for each sender
for a,cnt in sender_count.items():
    code=subprocess.run(['cast','code',a,'-r','https://mainnet.base.org'],capture_output=True,text=True).stdout.strip()
    is_contract = code not in ('','0x')
    vals=data_map[a]
    print(f"{'CONTRACT' if is_contract else 'EOA':9s} {cnt:3d}tx  from {a}  valsum={sum(vals)/1e6:.0f} USDC-equiv")