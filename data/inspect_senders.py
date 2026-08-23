import json, subprocess, concurrent.futures
rpc="https://mainnet.base.org"
txs=[l.strip() for l in open('cand_txs.txt') if l.strip()]
def get_from(tx):
    try:
        out=subprocess.run(['cast','tx',tx,'-r',rpc,'--json'],capture_output=True,text=True,timeout=30)
        d=json.loads(out.stdout)
        return tx, d.get('from')
    except Exception as e:
        return tx, 'ERR'
from collections import Counter
c=Counter()
with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
    for tx, fr in ex.map(get_from, txs):
        c[fr]+=1
for a,n in c.most_common(20):
    print(n,a)
