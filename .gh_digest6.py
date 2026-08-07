#!/usr/bin/env python3
"""Check repo root for BuildFailed file and check for any recent issues."""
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

# Check root contents
contents, s = api("contents/")
if s == 200:
    print("=== Root contents ===")
    for item in contents:
        print("  " + item["type"] + " " + item["name"])
else:
    print("Root contents:", s, contents.get("error",""))
print()

# Check for the BuildFailed file
bf, s = api("contents/BuildFailed")
if s == 200:
    print("BuildFailed file exists at root")
else:
    print("BuildFailed file: HTTP", s, bf.get("error",""))
print()

# Check any open issues
issues, s = api("issues?state=open&per_page=10&sort=updated")
if s == 200:
    print("=== Open Issues (" + str(len(issues)) + ") ===")
    for iss in issues:
        # Filter out PRs (PRs show up in issues endpoint too)
        if "pull_request" in iss:
            continue
        print("  #" + str(iss["number"]) + " " + iss["title"])
        print("      by " + iss["user"]["login"] + " (" + iss["updated_at"][:10] + ")")
    if not [i for i in issues if "pull_request" not in i]:
        print("  (none)")
else:
    print("Issues:", s, issues.get("error",""))
print()

# Check for recent commit activity on any branch
# Check the copilot and other active branches
for b in ["copilot/continue-development-phase", "feat/global-alpha-watch-slot-20260611", "claude/devio-reply-social-listener-g4oskc"]:
    co, s = api("commits?sha=" + b + "&per_page=2")
    if s == 200 and co:
        print("=== " + b + " latest ===")
        for c in co:
            print("  " + c["sha"][:7] + " " + c["commit"]["author"]["date"][:10] + " " + c["commit"]["author"]["name"] + " | " + c["commit"]["message"].split("\n")[0])
