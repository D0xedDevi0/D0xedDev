import json

with open('/tmp/avanti_tweets.json') as f:
    d = json.load(f)

data = d.get('data', [])
print("RESULTS:", len(data))
print("="*100)
for t in data:
    m = t.get('public_metrics', {})
    print(f"{t['id']} | {t['created_at']} | likes={m.get('like_count',0)} | {t['text']}")
    print("-"*80)