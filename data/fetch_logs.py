import subprocess, sys
rpc = 'https://mainnet.base.org'
bn = int(subprocess.check_output(['cast','block-number','-r',rpc]).decode())
print('block', bn)
frm = bn - 9000
out = subprocess.check_output(['cast','logs','--from-block',str(frm),'--address','0x44914408af82bC9983bbb330e3578E1105e11d4e','-r',rpc,'--json'])
open('/opt/data/D0XEDDEV/data/trades.json','wb').write(out)
print('wrote trades.json bytes', len(out))
