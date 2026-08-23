import json
d = json.load(open('/tmp/tweet2.json'))
r = d['data']['data']['tweetResult']['result']
nt = r.get('note_tweet', {}).get('note_tweet_results', {}).get('result', {}).get('text', 'NO_NOTE')
lg = r.get('legacy', {}).get('full_text', 'NO_LEGACY')
print('NOTE_LEN:', len(nt))
print(nt)
print('---LEGACY---')
print(lg)
