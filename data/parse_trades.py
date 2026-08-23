import json
logs=json.load(open('/opt/data/D0XEDDEV/data/logs.json'))
# Full window analysis: count Trade events (0xdf4eefe4) by block recency
HEAD=50150838
TRADE='0xdf4eefe414d2dc9d6c031e'
# categorize by recency windows
win_1k=[l for l in logs if HEAD-int(l['blockNumber'],16)<=1000]
win_2k=[l for l in logs if HEAD-int(l['blockNumber'],16)<=2000]
win_4k=[l for l in logs if HEAD-int(l['blockNumber'],16)<=4000]
win_8k=[l for l in logs]
def trades(ws): return [l for l in ws if l.get('topics',[''])[0]==TRADE]
print('Trade events last 1k blocks:', len(trades(win_1k)))
print('Trade events last 2k blocks:', len(trades(win_2k)))
print('Trade events last 4k blocks:', len(trades(win_4k)))
print('Trade events last 8k blocks:', len(trades(win_8k)))
# distinct traders via topics[2] (trader address) and topics[1]
for ws,label in [(win_1k,'1k'),(win_2k,'2k')]:
    tr=trades(ws)
    trs=set()
    for l in tr:
        t=l.get('topics',[])
        # trader usually topics[1] or [2]
        for i in (1,2):
            if len(t)>i and t[i]!='0x'*66: trs.add(t[i])
    print(f'{label}: distinct trader addrs {len(trs)}')
# latest trade senders
latest_tr=trades(win_1k)
print('--- latest 8 trades (block, trader topic, tx) ---')
for l in latest_tr[:8]:
    print(l['blockNumber'], l.get('topics',[''])[1][:18], l.get('topics',[''])[2][:18], l['transactionHash'][:18])
