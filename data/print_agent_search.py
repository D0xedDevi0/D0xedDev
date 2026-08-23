import json

with open('/tmp/s_agentg.json') as f:
    d = json.load(f)

data = d.get('data', [])
print("RESULTS:", len(data))
print("="*100)
for t in data:
    m = t.get('public_metrics', {})
    txt = t['text']
    low = txt.lower()
    flag = " <== AVANTIS" if ('avantis' in low) else ""
    print(f"{t['id']} | {t['created_at']} | likes={m.get('like_count',0)} rt={m.get('retweet_count',0)}{flag} | {txt[:150]}")
    print("-"*80)