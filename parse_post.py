import sys, json, datetime
d = json.load(sys.stdin)
try:
    r = d['data']['data']['tweetResult']['result']
except Exception as e:
    print("ERR", e, json.dumps(d)[:500])
    sys.exit()
lg = r.get('legacy', {})
print('created_at:', lg.get('created_at'))
print('full_text:', lg.get('full_text'))
print('retweet_count:', lg.get('retweet_count'))
print('favorite_count:', lg.get('favorite_count'))
print('user:', r.get('core', {}).get('user_results', {}).get('result', {}).get('legacy', {}).get('screen_name'))
print('mentions:', [m.get('screen_name') for m in lg.get('entities', {}).get('user_mentions', [])])
print('tweet_id:', r.get('rest_id'))
