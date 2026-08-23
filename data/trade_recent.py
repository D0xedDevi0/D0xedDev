import json, sys
data = json.load(open('/opt/data/D0XEDDEV/data/av_trade_recent.json'))
logs = data if isinstance(data, list) else data.get('result', [])
traders = {}
blocks = []
for l in logs:
    t = l.get('topics', [])
    if len(t) > 1:
        addr = t[1][-40:]
        traders[addr] = traders.get(addr, 0) + 1
    bn = l.get('blockNumber')
    if bn: blocks.append(int(bn,16) if isinstance(bn,str) and bn.startswith('0x') else bn)
print("trade events in recent window:", len(logs))
print("block span:", min(blocks) if blocks else None, "-", max(blocks) if blocks else None,
      "range:", (max(blocks)-min(blocks)) if blocks else None)
print("unique trade senders:", len(traders))
for a,c in sorted(traders.items(), key=lambda x:-x[1])[:8]:
    print("  0x%s"%a, c)