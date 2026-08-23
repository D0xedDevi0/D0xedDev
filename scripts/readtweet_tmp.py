import sys, json
d = json.load(sys.stdin)
r = d['data']['data']['tweetResult']['result']
legacy = r.get('legacy', {})
ft = legacy.get('full_text', r.get('note_tweet', {}).get('note_tweet_results', {}).get('result', {}).get('text', 'NO_TEXT'))
print("LEN:", len(ft))
print(ft)
