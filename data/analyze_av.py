import re, collections
txt = open('/tmp/av_ev.json').read()
blocks = re.split(r'- address:', txt)
senders = []
for b in blocks[1:]:
    toks = re.findall(r'0x(?:[0-9a-fA-F]{64}|[0-9a-fA-F]{40})', b)
    if len(toks) >= 3:
        # topic2 (indexed from addr) is usually token/collat; topic3 = trader
        senders.append(toks[2][:42])
c = collections.Counter(senders)
print('total sender events:', len(senders), 'distinct:', len(c))
for a, n in c.most_common(15):
    print(n, '\t', a)