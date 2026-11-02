import json, subprocess, sys, datetime
def q(query, n=30):
    p = subprocess.run(["xurl","search",query,"-n",str(n)],capture_output=True,text=True,
                       env={"HOME":"/opt/data","PATH":"/usr/bin:/bin:/opt/data/bin"})
    try:
        d=json.loads(p.stdout)
    except Exception:
        print("PARSE FAIL", p.stdout[:300]); return []
    return d.get("data") or []
def show(rows,label):
    print(f"### {label}  ({len(rows)} rows)")
    for r in sorted(rows,key=lambda x:x.get("id",""),reverse=True):
        t=" ".join((r.get("text") or "").split())
        print(f"  {r['id']} {r.get('created_at','')} {t[:190]}")
for query,label in [
  ("(veranta OR avantis) -from:D0xedDevi0","ANY-VERANTA recency"),
  ("(veranta OR avantis OR avantisfi) (agent OR agents OR MCP OR SDK OR autonomous) -from:D0xedDevi0","AGENT-WORDED"),
  ("from:verantaxyz","@verantaxyz feed"),
  ("(avantis OR veranta) (launch OR launching OR partnership OR integrate OR integrates OR SDK) -from:D0xedDevi0","LAUNCH/PARTNER"),
  ("(agent OR agents) (perp OR perps) (base OR onchain) -from:D0xedDevi0","AGENTS x PERPS base"),
]:
    show(q(query),label); print()
