import subprocess
rpc='https://mainnet.base.org'
def code(a):
    return subprocess.check_output(['cast','code',a,'-r',rpc]).decode().strip()
# EIP-7702 delegation: code = 0x + 'ef0100' + 40hex addr. addr starts at index 8
for a in ['0x3c286a7d1d44eca9711d05764b8d0c59250a0c8a','0x58b8bd0ca4ec75f1fa9f5f5b08c2af3dc55ac955','0x0915deb3ad5b7ca1c7e8b4d4074463a82eac3421','0x6aeea90d8e4bd8148188d649f313eb2d897d5667','0x63952b652f11263eee1db396b2023f5e6070119b','0xd20b1b629875f93a5eebe961640a97812d8c8826']:
    c=code(a)
    imp='0x'+c[8:48] if c.startswith('0xef0100') else ''
    ic=code(imp) if len(imp)==42 else ''
    print(a,'-> impl',imp,'impl_len',len(ic))
    if ic: print('    implhead',ic[:120])