import subprocess, json
rpc='https://mainnet.base.org'
ci={}
for a in ['0x3c286a7d1d44eca9711d05764b8d0c59250a0c8a','0x58b8bd0ca4ec75f1fa9f5f5b08c2af3dc55ac955']:
    code=subprocess.check_output(['cast','code',a,'-r',rpc]).decode().strip()
    # impl = bytes 2..22
    imp='0x'+code[10:50] if len(code)>=50 else 'n/a'
    ci[a]=imp
    print(a,'-> impl',imp)
    # get impl code size
    imp_code=subprocess.check_output(['cast','code',imp,'-r',rpc]).decode().strip() if imp.startswith('0x') else ''
    print('   impl code len:',len(imp_code))
    print('   impl code head:',imp_code[:120])
    # try creator if possible
# Also check the plain CONTRACT sender
a='0x1040ca9b2fcfb45684e9a49719dd83558937f3f5'
code=subprocess.check_output(['cast','code',a,'-r',rpc]).decode().strip()
print('CONTRACT 0x1040... code head:',code[:150], 'len',len(code))