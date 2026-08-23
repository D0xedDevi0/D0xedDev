import json, subprocess, concurrent.futures
rpc="https://mainnet.base.org"
txs=[l.strip() for l in open('cand_txs.txt') if l.strip()]
def get_from(tx):
    try:
        out=subprocess.run(['cast','tx',tx,'-r',rpc,'--json'],capture_output=True,text=True,timeout=30)
        d=json.loads(out.stdout)
        return d.get('from')
    except Exception:
        return None
from collections import Counter
c=Counter()
with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
    for fr in ex.map(get_from, txs):
        if fr: c[fr]+=1
print('unique senders:',len(c))
# check codesize of top senders
top=[a for a,_ in c.most_common(25)]
def code(a):
    try:
        r=subprocess.run(['cast','codesize',a,'-r',rpc],capture_output=True,text=True,timeout=30)
        return a,r.stdout.strip()
    except: return a,'ERR'
with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
    for a,sz in ex.map(code,top):
        if sz not in ('0',''):
            print('CONTRACT(agent?)',a,'codesize',sz)
print('--- all senders max tx ---')
print('max txs by one sender:',max(c.values()))
