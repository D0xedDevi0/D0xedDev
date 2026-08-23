import json, collections
data = json.load(open('/tmp/av_ev.json'))
print('logs count:', len(data))
# Each log: {'address':..., 'topics': [...], 'data':..., 'blockNumber':..., 'transactionHash':..., 'logIndex':...}
# Topic[0]=event sig; indexed args follow. Extract candidate sender (topic[2] typical for these trade events) + blockNumber + txhash
rows = []
for L in data:
    t = L.get('topics', [])
    bn = int(L.get('blockNumber', 0), 16) if isinstance(L.get('blockNumber'), str) else L.get('blockNumber')
    rows.append((bn, t, L.get('transactionHash')))
rows.sort()
print('block range:', rows[0][0], '->', rows[-1][0], '(span', rows[-1][0]-rows[0][0], 'blocks)')
# Top addresses among topic[1] and topic[2]
c1 = collections.Counter()
for bn, t, h in rows:
    if len(t) > 1:
        a = t[1]
        c1[(a, 'topic1')] += 1
    if len(t) > 2:
        c1[(t[2], 'topic2')] += 1
print('--- topic[1] (likely trader/collateral) ---')
for k, n in c1.most_common(8):
    print(n, k[0], k[1])
# txhash diversity
tx = collections.Counter(h for _, _, h in rows)
print('distinct tx:', len(tx))
