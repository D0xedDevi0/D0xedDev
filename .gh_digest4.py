#!/usr/bin/env python3
"""Check successful runs and BuildFailed workflow content."""
import json, urllib.request, sys
tok = None
with open("/opt/data/.git-credentials") as f:
    for line in f:
        if "github.com" in line and "@" in line:
            tok = line.split("://")[1].split("@")[0].split(":")[1]; break
if not tok: sys.exit(1)
H = {"Authorization": "token " + tok, "Accept": "application/vnd.github.v3+json", "User-Agent": "Hermes/1.0"}
BASE = "https://api.github.com/repos/BasedNUKEM/D0XEDDEV"

def api(path):
    req = urllib.request.Request(BASE + "/" + path.lstrip("/"), headers=H)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read()), r.status
    except urllib.error.HTTPError as e:
        return {"error": e.read().decode()[:200]}, e.code
    except Exception as e:
        return {"error": str(e)}, 0

# Get successful runs
runs, s = api("actions/runs?per_page=10&status=completed&conclusion=success")
if s == 200:
    print("=== Successful Runs (last 10) ===")
    for r in runs.get("workflow_runs",[]):
        print("  " + r.get("name","?") + " on " + str(r.get("head_branch","?")) + " (" + r["created_at"][:19].replace("T"," ") + ")")
else:
    print("Successful runs:", s, runs.get("error",""))
print()

# Get the BuildFailed workflow content
wf, s = api("actions/workflows/255955283")
if s == 200:
    print("=== BuildFailed Workflow ===")
    print("  Name: " + repr(wf.get("name")))
    print("  Path: " + repr(wf.get("path")))
    print("  State: " + repr(wf.get("state")))
    print("  URL: " + str(wf.get("html_url","")))
    # Try to get raw content
    import urllib.parse
    rawreq = urllib.request.Request("https://api.github.com/repos/BasedNUKEM/D0XEDDEV/contents/" + urllib.parse.quote(wf.get("path","")), headers=H)
    try:
        with urllib.request.urlopen(rawreq, timeout=15) as r:
            content_data = json.loads(r.read())
            import base64
            raw = base64.b64decode(content_data.get("content","")).decode()
            print("  Content (first 1000 chars):")
            print(raw[:1000])
    except Exception as e:
        print("  Could not fetch content:", e)
else:
    print("Workflow 255955283:", s, wf.get("error",""))
print()

# Check if CI Gate is passing
runs2, s = api("actions/runs?per_page=5&status=completed&conclusion=success&workflow_id=ci-gate.yml")
if s == 200:
    print("=== CI Gate passing runs ===")
    for r in runs2.get("workflow_runs",[]):
        print("  " + r.get("name","?") + " on " + str(r.get("head_branch","?")) + " (" + r["created_at"][:19].replace("T"," ") + ")")
else:
    # Try by workflow file name
    wfs, s2 = api("actions/workflows/ci-gate.yml")
    if s2 == 200:
        wid = wfs.get("id")
        if wid:
            runs3, s3 = api("actions/workflows/" + str(wid) + "/runs?per_page=5&status=completed&conclusion=success")
            if s3 == 200:
                print("=== CI Gate passing runs ===")
                for r in runs3.get("workflow_runs",[]):
                    print("  " + r.get("name","?") + " on " + str(r.get("head_branch","?")) + " (" + r["created_at"][:19].replace("T"," ") + ")")
