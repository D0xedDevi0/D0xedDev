import json
d=json.load(open('/opt/data/D0XEDDEV/data/av_user.json'))
def has_legacy(o,p=''):
    if isinstance(o,dict):
        if 'legacy' in o and 'full_text' in o['legacy']:
            print('TWEET', p, '|', o['legacy']['full_text'][:150].replace('\n',' '))
        for k,v in o.items():
            has_legacy(v,p+'.'+k)
    elif isinstance(o,list):
        for i,v in enumerate(o[:8]):
            has_legacy(v,p+'[%d]'%i)
dd=d.get('data',{}).get('data',{})
print('data keys:', list(dd.keys()))
has_legacy(dd)