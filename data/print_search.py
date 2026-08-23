import json

with open('/tmp/s_all.json') as f:
    d = json.load(f)

data = d.get('data', [])
print("RESULTS:", len(data))
print("="*100)
for t in data:
    metrics = t.get('public_metrics', {})
    print(f"{t['id']} | {t['created_at']} | likes={metrics.get('like_count',0)} rt={metrics.get('retweet_count',0)} | {t['text']}")
    print("-"*80)