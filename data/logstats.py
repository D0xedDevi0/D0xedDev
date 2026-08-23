import json, sys
path = sys.argv[1]
with open(path) as f:
    d = json.load(f)
print('num logs:', len(d))
# group by topic
from collections import Counter
topics = Counter()
senders = Counter()
for e in d:
    topics[e.get('topics', [])[0]] += 1
    senders[e.get('address','')] += 1
print('TOPICS:', dict(topics))
print('NUM UNIQUE SENDERS:', len(senders))
print('TOP SENDERS:')
for a, c in senders.most_common(12):
    print(' ', c, a)
