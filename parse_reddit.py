import sys, json, datetime
d = json.load(sys.stdin)
post = d[0]['data']['children'][0]['data']
print('title:', post.get('title'))
print('created_utc:', post.get('created_utc'))
print('created:', datetime.datetime.utcfromtimestamp(post.get('created_utc', 0)))
print('selftext:', post.get('selftext', '')[:1200])
print('---COMMENTS---')
def walk(children, depth=0):
    for c in children:
        if c.get('kind') != 't1':
            continue
        dd = c['data']
        print(' ' * depth, 'by', dd.get('author'), '|', datetime.datetime.utcfromtimestamp(dd.get('created_utc', 0)).strftime('%Y-%m-%d %H:%M'), '|', dd.get('body', '')[:220].replace(chr(10), ' '))
        reps = dd.get('replies')
        if reps and isinstance(reps, dict):
            walk(reps['data']['children'], depth + 1)
walk(d[1]['data']['children'])
