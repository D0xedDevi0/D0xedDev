import json, collections, subprocess, glob
RPC='https://mainnet.base.org'
ADDR='0x44914408af82bC9983bbb330e3578E1105e11d4e'
block = int(subprocess.run(['cast','block-number','-r',RPC],capture_output=True,text=True).stdout)
CHUNK=4000
N=6  # last 24000 blocks
rows=[]
for i in range(N):
    to = block - i*CHUNK
    frm = to - CHUNK + 1
    r = subprocess.run(['cast','logs','--from-block',str(frm),'--to-block',str(to),'--address',ADDR,'-r',RPC,'--json'],capture_output=True,text=True)
    try:
        d = json.loads(r.stdout)
        rows.extend(d)
    except Exception as e:
        print('chunk',i,'parse fail',e, r.stdout[:200], r.stderr[:200])
rows.sort(key=lambda L: int(L['blockNumber'],16))
print('total logs:', len(rows), 'block range:', int(rows[0]['blockNumber'],16), '->', int(rows[-1]['blockNumber'],16))
c1=collections.Counter(); c2=collections.Counter()
for L in rows:
    t=L['topics']
    if len(t)>1: c1[t[1]]+=1
    if len(t)>2: c2[t[2]]+=1
print('--- topic[1] top ---')
for a,n in c1.most_common(8): print(n, a)
print('--- topic[2] top ---')
for a,n in c2.most_common(8): print(n, a)
# recent 6000 block subset timing
print('distinct tx:', len(set(L['transactionHash'] for L in rows)))
