import sys, json
d = json.load(sys.stdin)
inner = d.get('data', d)
r = inner.get('data', {}).get('tweetResult', {}).get('result', {})
legacy = r.get('legacy', {})
print("TEXT:", legacy.get('full_text', ''))
print("METRICS:", legacy.get('public_metrics'))
print("USER:", r.get('core', {}).get('user_results', {}).get('result', {}).get('legacy', {}).get('screen_name'))
print("CREATED:", legacy.get('created_at'))
