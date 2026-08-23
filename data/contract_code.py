import subprocess
rpc='https://mainnet.base.org'
addrs=['0x3c286a7d1d44eca9711d05764b8d0c59250a0c8a','0x58b8bd0ca4ec75f1fa9f5f5b08c2af3dc55ac955','0xc4da129e6be5134420d48523922a66f9c8ef1c51','0x0d82738c98faca9dc4a76780cc0ac2823b602506']
for a in addrs:
    code=subprocess.check_output(['cast','code',a,'-r',rpc]).decode().strip()
    print('===',a,'===')
    print('CODE:',code[:200])
    # try to identify via etherescan source listing not available; attempt bytecode pattern