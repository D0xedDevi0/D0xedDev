import json, subprocess
W="0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
def jget(url):
    for _ in range(3):
        p=subprocess.run(["curl","-s","--max-time","30","-A","Mozilla/5.0",url],capture_output=True,text=True)
        try: return json.loads(p.stdout)
        except Exception: continue
    return None
urls=[
 f"https://api.avantisfi.com/v2/history/portfolio/profit-loss/{W}/grouped/2026-11-02",
 f"https://api.avantisfi.com/v2/history/portfolio/top/{W}/2026-11-02",
 f"https://api.avantisfi.com/v2/history/portfolio/history/{W}/2026-11-02",
 f"https://core.avantisfi.com/user-data?trader={W}",
]
for u in urls:
    d=jget(u)
    print("==",u)
    print(json.dumps(d)[:1500])
