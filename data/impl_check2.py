import subprocess
rpc='https://mainnet.base.org'
def code(a):
    return subprocess.check_output(['cast','code',a,'-r',rpc]).decode().strip()
# EIP-7702: code = 0xef0100 + 40-hex-addr
for a in ['0x3c286a7d1d44eca9711d05764b8d0c59250a0c8a','0x58b8bd0ca4ec75f1fa9f5f5b08c2af3dc55ac955','0x0d82738c98faca9dc4a76780cc0ac2823b602506','0x354c75bb0cd0bdd4a0aa45ca26513c715f89ace4','0x0915deb3ad5b7ca1c7e8b4d4074463a82eac3421','0x796994c45e5e6afa256c44f13351ff74854d49f2']:
    c=code(a)
    imp=c[10:] if c.startswith('0xef0100') else ''
    imp='0x'+imp
    ic=code(imp) if imp.startswith('0x') and len(imp)==42 else ''
    print(a)
    print('   EIP7702 impl:',imp,'  impl_code_len:',len(ic))
    if ic: print('   impl head:',ic[:100])