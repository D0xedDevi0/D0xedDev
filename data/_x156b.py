import json, subprocess, datetime
ENV={"HOME":"/opt/data","PATH":"/usr/bin:/bin:/opt/data/bin"}
QS=[("AVANTIS-any","(veranta OR avantis OR avantisfi) -from:D0xedDevi0"),
    ("AGENT+MCP","(avantisfi OR veranta) (agent OR agents OR MCP OR SDK OR autonomous) -from:D0xedDevi0"),
    ("PERPS-AGENT","(agent OR agents) (perps OR perpetuals) base -from:D0xedDevi0")]
for label,q in QS:
    p=subprocess.run(["xurl","search",q,"-n","25"],capture_output=True,text=True,env=ENV,timeout=150)
    try: d=json.loads(p.stdout)
    except Exception: print(f"== {label}: parse fail {p.stdout[:200]}"); continue
    rows=sorted(d.get("data") or [],key=lambda x:x["id"],reverse=True)
    print(f"== {label}  n={len(rows)}")
    for r in rows[:10]:
        print("  ",r["id"],r["created_at"],"|",r["text"][:150].replace("\n"," / "))
