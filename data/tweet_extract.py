import json, sys
path = sys.argv[1]
with open(path) as f:
    d = json.load(f)
r = d['data']['data']['tweetResult']['result']
leg = r.get('legacy', {})
print('TEXT:', leg.get('full_text'))
print('DATE:', leg.get('created_at'))
print('LIKES:', leg.get('favorite_count'))
print('RETWEETS:', leg.get('retweet_count'))
print('REPLIES:', leg.get('reply_count'))
# author
if 'user_results' in r.get('core', {}):
    u = r['core']['user_results']['result']['legacy']
    print('AUTHOR:', u.get('screen_name'))
