import re, json
data=open('/tmp/av_full.json').read()
entries=data.split('- address:')
traders={}
blocks=[]
trade_topic='df4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3'
for e in entries[1:]:
    m=re.search(r'blockNumber: (\d+)',e)
    t=re.search(r'topics: \[\n\s*0x([0-9a-f]{64})\n\s*0x000000000000000000000000([0-9a-f]{40})',e)
    if m: blocks.append(int(m.group(1)))
    if t and t.group(1)==trade_topic:
        traders['0x'+t.group(2)]=traders.get('0x'+t.group(2),0)+1
print('total entries:',len(entries)-1)
if blocks:
    print('block range:',min(blocks),'-',max(blocks),'span',max(blocks)-min(blocks),'blocks')
print('trade events:',sum(traders.values()))
print('unique trader addrs:',len(traders))
top=sorted(traders.items(),key=lambda x:-x[1])[:15]
for a,c in top: print(' ',a,c)
json.dump(traders,open('/opt/data/D0XEDDEV/data/av_traders_recent.json','w'))
