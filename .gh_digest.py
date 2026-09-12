#!/usr/bin/env python3
import json, urllib.request, sys
REPO = "D0xedDevi0/D0XEDDEV"
BASE = "https://api.github.com/repos/" + REPO
creds_file = "/opt/data/.git-credentials"
tok = None
try:
    with open(creds_file) as f:
        for line in f:
            line = line.strip()
            if "github.com" in line and "@" in line:
                tok = line.split("://")[1].split("@")[0].split(":")[1]
                break
except Exception as e:
    print("ERROR reading creds:", e); sys.exit(1)
if not tok:
    print("ERROR: no token"); sys.exit(1)
H = {"Authorization": "token " + tok, "Accept": "application/vnd.github.v3+json", "User-Agent": "Hermes/1.0"}
def api(path):
    req = urllib.request.Request(BASE + "/" + path.lstrip("/"), headers=H)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read()), r.status
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        try:
            msg = json.loads(body).get("message", e.reason)
        except Exception:
            msg = body[:200] or str(e.reason)
        return {"error": msg, "status": e.code}, e.code
    except Exception as e:
        return {"error": str(e)}, 0
R = []
# 1 rate limit
r, s = api("../../rate_limit")
R.append("Rate limit: " + (str(r.get("rate",{}).get("remaining","?")) if s==200 else str(r.get("error","?"))) + " remaining")
# 2 open PRs
prs, s = api("pulls?state=open&per_page=20")
if s == 200:
    R.append("\n## Open PRs (" + str(len(prs)) + ")")
    for pr in prs:
        n = str(pr["number"]); t = pr["title"]; a = pr["user"]["login"]
        m = pr.get("mergeable"); ms = pr.get("mergeable_state","?")
        ms2 = ms
        if m is True: ms2 += " (MERGEABLE)"
        elif m is False: ms2 += " (CONFLICT)"
        elif m is None: ms2 += " (pending)"
        br = pr["head"]["ref"]; ba = pr.get("base",{}).get("ref","?")
        R.append("  #" + n + ": " + t)
        R.append("       by " + a + " | " + br + " -> " + ba + " | " + ms2)
        ck, cs = api("commits/" + pr["head"]["sha"] + "/check-runs?per_page=20")
        if cs == 200:
            runs = ck.get("check_runs", [])
            fails = [r for r in runs if r.get("conclusion") in ("failure","cancelled","timed_out")]
            pend = [r for r in runs if r.get("status") != "completed"]
            if runs:
                R.append("       Checks: " + str(len(runs)) + " total, " + str(len(fails)) + " fail, " + str(len(pend)) + " pending")
                for r2 in fails:
                    R.append("         FAIL: " + r2["name"])
        else:
            R.append("       Checks API: HTTP " + str(cs))
else:
    R.append("\n## Open PRs - HTTP " + str(s) + ": " + str(prs.get("error","")))
# 3 latest completed workflow runs
wf, s = api("actions/runs?per_page=10&status=completed")
if s == 200:
    runs = wf.get("workflow_runs", [])
    R.append("\n## Latest Completed Workflow Runs (" + str(len(runs)) + ")")
    for r in runs:
        c = r.get("conclusion","?")
        R.append("  " + c.upper() + " | " + r["name"] + " on " + str(r["head_branch"]) + " (" + r["created_at"][:19].replace("T"," ") + ")")
else:
    R.append("\n## Workflow Runs - HTTP " + str(s) + ": " + str(wf.get("error","")))
# 4 failed runs
fs, s = api("actions/runs?per_page=30&status=completed&conclusion=failure")
if s == 200:
    fails = fs.get("workflow_runs", [])
    R.append("\n## Failed/Errored Runs (" + str(len(fails)) + ")")
    for r in fails[:15]:
        R.append("  FAIL: " + r["name"] + " on " + str(r["head_branch"]) + " (" + r["created_at"][:19].replace("T"," ") + ")")
        R.append("     " + r.get("html_url",""))
else:
    R.append("\n## Failed Runs - HTTP " + str(s))
# 5 recent commits
for branch in ["main", "master"]:
    co, s = api("commits?sha=" + branch + "&per_page=10")
    if s == 200:
        R.append("\n## Recent Commits (" + branch + ")")
        for c in co:
            R.append("  " + c["sha"][:7] + " | " + c["commit"]["author"]["date"][:10] + " | " + c["commit"]["author"]["name"] + " | " + c["commit"]["message"].split("\n")[0])
        break
else:
    R.append("\n## Recent Commits - HTTP " + str(s))
# 6 dependabot alerts
al, s = api("dependabot/alerts?state=open&per_page=20")
if s == 200:
    ch = []
    for a in al:
        sa = a.get("security_advisory",{}) or {}
        sv = a.get("security_vulnerability",{}) or {}
        sev = sa.get("severity","?")
        pkg = sv.get("package",{}).get("name") or sa.get("package_name","?") or sa.get("summary","?")[:40]
        if sev in ("critical","high"):
            ch.append((sev.upper(), pkg, sa.get("summary","")[:120], a.get("html_url","")))
    R.append("\n## Dependabot Alerts (" + str(len(al)) + " open, " + str(len(ch)) + " crit/high)")
    for sev, pkg, summary, url in ch:
        R.append("  " + sev + ": " + pkg + " - " + summary)
        R.append("     " + url)
    if not ch:
        R.append("  No critical/high alerts.")
else:
    R.append("\n## Dependabot Alerts - HTTP " + str(s) + ": " + str(al.get("error","")))
print("\n".join(R))
