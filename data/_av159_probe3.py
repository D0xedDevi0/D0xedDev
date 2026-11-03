import json,subprocess
def curl(url,timeout=60):
    p=subprocess.run(["curl","-s","--max-time",str(timeout),"-A","Mozilla/5.0",url],capture_output=True,text=True)
    try: return json.loads(p.stdout)
    except: return None
d=curl("https://data.avantisfi.com/v2/trading")
pi=d["pairInfos"]
print("pairCount",d.get("pairCount"),"totalOi",d.get("totalOi"))
for i in [154,79,115,116,21,43,0,1,62,117,118,119]:
    p=pi.get(str(i))
    if not p: print(i,"MISSING"); continue
    a=p["feed"]["attributes"]
    print(f"  pair {i}: {a.get('symbol')} type={a.get('assetType')} maxLev={p['leverages']['maxLeverage']} open={a.get('isOpen')}")
