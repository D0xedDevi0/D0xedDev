import json, subprocess, time, collections
RPC='https://mainnet.base.org'
ADDR='0x44914408af82bC9983bbb330e3578E1105e11d4e'
def sh(c):
    return subprocess.run(c,capture_output=True,text=True)
block=int(sh(['cast','block-number','-r',RPC]).stdout)
# last 8000 blocks (~2.2h), get all logs with txhash + block
r=sh(['cast','logs','--from-block',str(block-8000),'--to-block',str(block),'--address',ADDR,'-r',RPC,'--json'])
logs=json.loads(r.stdout)
print('events last 8000 blocks:',len(logs))
# get tx.from for each distinct tx (sample)
txs=list(set(L['transactionHash'] for L in logs))
print('distinct tx:',len(txs))
senders=[]
for tx in txs[:120]:
    tr=sh(['cast','tx',tx,'-r',RPC,'--json'])
    try:
        d=json.loads(tr.stdout)
        senders.append((d.get('from'),d.get('to'),int(d.get('blockNumber'),16)))
    except: pass
c=collections.Counter(s[0] for s in senders)
print('--- tx senders (from) top ---')
for a,n in c.most_common(10): print(n,a)
# block timestamps for timing
now=time.time()
for L in logs:
    bn=int(L['blockNumber'],16)
    ts=int(sh(['cast','block',str(bn),'-r',RPC,'--json']).stdout and json.loads(sh(['cast','block',str(bn),'-r',RPC,'--json']).stdout).get('timestamp') or 0)
    break
print('oldest event block',logs[0]['blockNumber'],'newest',logs[-1]['blockNumber'])
print('current block',block)
