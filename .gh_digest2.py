#!/usr/bin/env python3
"""Fetch extra details about the failing workflows."""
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

# Rate limit proper
req = urllib.request.Request("https://api.github.com/rate_limit", headers=H)
with urllib.request.urlopen(req) as r:
    rl = json.loads(r.read())
print("Rate limit core remaining:", rl.get("rate",{}).get("remaining"))
print()

# Get the 3 most recent failed runs with full detail
runs, s = api("actions/runs?per_page=5&status=completed&conclusion=failure")
if s == 200:
    for i, wf in enumerate(runs.get("workflow_runs",[])):
        print("=== FAILED RUN " + str(i+1) + " ===")
        print("  Name:         " + repr(wf.get("name")))
        print("  Display:      " + repr(wf.get("display_title")))
        print("  Event:        " + repr(wf.get("event")))
        print("  Branch:       " + repr(wf.get("head_branch")))
        print("  Conclusion:   " + repr(wf.get("conclusion")))
        print("  Created:      " + str(wf.get("created_at")))
        print("  Workflow ID:  " + str(wf.get("workflow_id")))
        print("  URL:          " + str(wf.get("html_url")))
        # Try to get the workflow name
        wid = wf.get("workflow_id")
        if wid:
            wfd, ws = api("actions/workflows/" + str(wid))
            if ws == 200:
                print("  WF Name:      " + repr(wfd.get("name")))
                print("  WF Path:      " + repr(wfd.get("path")))
        print()
else:
    print("Failed runs API error:", runs)

# List recent PRs
prs, s = api("pulls?state=all&per_page=5&sort=updated&direction=desc")
if s == 200:
    print("=== Recent PR Activity (last 5, any state) ===")
    for pr in prs:
        print("  #" + str(pr["number"]) + " [" + pr["state"] + "] " + pr["title"])
        print("      updated " + pr["updated_at"][:19] + " by " + pr["user"]["login"])
else:
    print("PR API error:", prs)
