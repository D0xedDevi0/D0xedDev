import json, subprocess, datetime
logs=json.load(open('/opt/data/D0XEDDEV/data/logs.json'))
TRADE='0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3'
tr=[l for l in logs if l.get('topics',[''])[0]==TRADE]
blocks=sorted({int(l['blockNumber'],16) for l in tr})
# get timestamps for latest few blocks
for b in blocks[-4:]:
    out=subprocess.run(['cast','block',str(b),'-r','https://mainnet.base.org'],capture_output=True,text=True)
    ts=None
    for line in out.stdout.splitlines():
        if 'timestamp' in line:
            ts=int(line.split()[1],16) if '0x' in line else int(line.split()[1])
    if ts:
        print(hex(b), datetime.datetime.utcfromtimestamp(ts).strftime('%Y-%m-%d %H:%M:%S'))
