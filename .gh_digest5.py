#!/usr/bin/env python3
"""Check specific workflow runs with proper filtering."""
import json, urllib.request, sys
tok = None
with open("/opt/data/.git-credentials") as f:
    for line in f:
        if "github.com" in line and "@" in line:
            tok = line.split("://")[1].split("@")[0].split(":")[1]; break
if not tok: sys.exit(1)
H = {"Authorization": "token " + tok, "Accept": "application/vnd.github.v3+json", "User-Agent": "Hermes/1.0"}
BASE = "https://api.github.com/repos/D0xedDevi0/D0XEDDEV"
def api(path):
    req = urllib.request.Request(BASE + "/" + path.lstrip("/"), headers=H)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read()), r.status
    except urllib.error.HTTPError as e:
        return {"error": e.read().decode()[:200]}, e.code

# Try CI Gate workflow by name
wfs, s = api("actions/workflows/ci-gate.yml")
if s == 200:
    wid = wfs.get("id")
    print("CI Gate workflow ID:", wid)
    # Get runs with actual conclusion filtering
    for c in ["success", "failure", "startup_failure", "cancelled"]:
        runs, s2 = api("actions/workflows/" + str(wid) + "/runs?per_page=3&status=completed&conclusion=" + c)
        if s2 == 200:
            rlist = runs.get("workflow_runs",[])
            for r in rlist:
                print("  CI Gate [" + c + "]: " + r.get("name","?") + " on " + str(r.get("head_branch","?")) + " (" + r["created_at"][:19].replace("T"," ") + ")")
else:
    print("CI Gate workflow not found:", s)
print()

# Same for CI D0xedDev Hub
wfs2, s = api("actions/workflows/ci.yml")
if s == 200:
    wid2 = wfs2.get("id")
    print("CI - D0xedDev Hub workflow ID:", wid2)
    for c in ["success", "failure", "startup_failure"]:
        runs, s2 = api("actions/workflows/" + str(wid2) + "/runs?per_page=3&status=completed&conclusion=" + c)
        if s2 == 200:
            rlist = runs.get("workflow_runs",[])
            for r in rlist:
                print("  CI [" + c + "]: " + r.get("name","?") + " on " + str(r.get("head_branch","?")) + " (" + r["created_at"][:19].replace("T"," ") + ")")
else:
    print("CI workflow not found:", s)
print()

# Check all recent runs by event type
runs, s = api("actions/runs?per_page=20&status=completed")
if s == 200:
    print("=== All recent runs (last 20) ===")
    for r in runs.get("workflow_runs",[]):
        nm = r.get("name","?") or "(unnamed)"
        ev = r.get("event","?")
        conc = r.get("conclusion","?")
        br = str(r.get("head_branch","?"))
        dt = r["created_at"][:19].replace("T"," ")
        print("  [" + ev + "] " + nm + " -> " + conc + " on " + br + " (" + dt + ")")
