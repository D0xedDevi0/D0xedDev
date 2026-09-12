#!/usr/bin/env python3
"""Check branches and other workflow info."""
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

# List all workflows
wfs, s = api("actions/workflows?per_page=20")
if s == 200:
    print("=== Workflows ===")
    for w in wfs.get("workflows",[]):
        state = w.get("state","?")
        print("  [" + state + "] " + w.get("name","?") + " (" + w.get("path","?") + ")")
print()

# List branches with recent activity
branches, s = api("branches?per_page=20&sort=updated_days_ago")
if s == 200:
    print("=== Branches ===")
    for b in branches:
        print("  " + b["name"] + " (sha: " + b["commit"]["sha"][:7] + ")")
print()

# List recent pushes across all branches
for branch in ["main", "feat/social-control-plane-ml-persistence", "base-risk-api", "chore/scrub-openclaw-lobster-signature", "fix/pr640-salvage"]:
    co, s = api("commits?sha=" + branch + "&per_page=3")
    if s == 200 and co:
        print("=== Commits on " + branch + " ===")
        for c in co:
            dt = c["commit"]["author"]["date"][:19].replace("T"," ")
            print("  " + c["sha"][:7] + " " + dt + " " + c["commit"]["author"]["name"] + " | " + c["commit"]["message"].split("\n")[0])
