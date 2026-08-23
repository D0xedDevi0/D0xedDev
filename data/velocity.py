import json, collections

data = json.load(open('/opt/data/D0XEDDEV/data/av_logs.json'))
logs = data if isinstance(data, list) else data.get('result', [])
TRADE='0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3'

trades=[l for l in logs if l.get('topics') and l['topics'][0]==TRADE]
print("total trade events:", len(trades))
# block span
bns=[int(l.get('blockNumber'),16) if isinstance(l.get('blockNumber'),str) and l['blockNumber'].startswith('0x') else l.get('blockNumber') for l in trades]
bns=[b for b in bns if isinstance(b,int)]
print("trade block span:", min(bns),"-",max(bns),"range:",max(bns)-min(bns))
# split halves by time
mid=(min(bns)+max(bns))//2
first=[b for b in bns if b<=mid]; second=[b for b in bns if b>mid]
print("trade count first half:", len(first), "second half:", len(second))
# unique traders
tc=collections.Counter(l['topics'][1][-40:] for l in trades if len(l.get('topics',[]))>1)
print("unique trade sender wallets:", len(tc))
print("top:", [ (a,c) for a,c in tc.most_common(6)])