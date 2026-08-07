#!/usr/bin/env python3
import json, urllib.request, sys
from datetime import datetime, timezone, timedelta

REPO = "BasedNUKEM/D0XEDDEV"
creds_path = "/opt/data/.git-credentials"
token = None
try:
    with open(creds_path) as f:
        line = f.read().strip()
    if "oauth:" in line:
        token = line.split("oauth:")[1].split("@")[0]
except Exception as e:
    print("ERROR: " + str(e))
    sys.exit(1)
if not token:
    print("ERROR: No token")
    sys.exit(1)

HEADERS = {"Authorization": "token " + token, "Accept": "application/vnd.github.v3+json", "User-Agent": "hermes-agent-cron"}

def api_get(path):
    url = "https://api.github.com/repos/" + REPO + "/" + path
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        print("HTTP " + str(e.code) + ": " + body[:300])
        return None

def fmt_time(ts):
    if not ts: return "N/A"
    try:
        d = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        return d.strftime("%Y-%m-%d %H:%M UTC")
    except: return ts

now = datetime.now(timezone.utc)
cutoff = now - timedelta(hours=2)
cutoff_str = cutoff.strftime("%Y-%m-%dT%H:%M:%SZ")

print("CHECKING BasedNUKEM/D0XEDDEV...")
print()

# 1. Open PRs targeting main
print("=== OPEN PRs TARGETING main ===")
open_prs = api_get("pulls?state=open&base=main&per_page=30")
if open_prs is None:
    print("  Failed to fetch open PRs")
elif not open_prs:
    print("  None")
else:
    for pr in open_prs:
        draft_str = " [DRAFT]" if pr.get("draft") else ""
        created = fmt_time(pr["created_at"])
        print(f"  #{pr['number']}{draft_str} | {pr['title']}")
        print(f"       Author: {pr['user']['login']}  |  Created: {created}")
        print(f"       URL: {pr['html_url']}")
        checks = api_get("commits/" + pr["head"]["sha"] + "/check-runs?per_page=5")
        if checks and "check_runs" in checks and checks["check_runs"]:
            states = {}
            for cr in checks["check_runs"]:
                s = cr["status"] if cr["status"] != "completed" else cr["conclusion"]
                states[s] = states.get(s, 0) + 1
            print(f"       Checks: {", ".join(f'{k}={v}' for k,v in states.items())}")
        print()

# 2. PRs merged/closed in last 2 hours
print("=== PRs MERGED/CLOSED in last 2 hours (since " + cutoff_str + ") ===")
closed_prs = api_get("pulls?state=closed&sort=updated&direction=desc&per_page=10")
found = False
if closed_prs:
    for pr in closed_prs:
        if pr["updated_at"] >= cutoff_str:
            if pr.get("merged_at"):
                action = "MERGED"
                at = fmt_time(pr["merged_at"])
            else:
                action = "CLOSED (unmerged)"
                at = fmt_time(pr["closed_at"])
            found = True
            print(f"  #{pr['number']} {action} | {pr['title']} | {pr['user']['login']} | {at}")
            print(f"       {pr['html_url']}")
if not found:
    print("  None")
print()

# 3. Latest deploy workflow
print("=== LATEST DEPLOY VPS PRODUCTION WORKFLOW ===")
workflows = api_get("actions/workflows")
if workflows and "workflows" in workflows:
    deploy_wfs = [w for w in workflows["workflows"] if "deploy" in w["name"].lower() or "vps" in w["name"].lower() or "production" in w["name"].lower()]
    if not deploy_wfs:
        print("  No deploy/VPS/production workflow found by name. All workflows:")
        for w in workflows["workflows"]:
            print(f"    - {w['name']} ({w['path']})")
        deploy_wfs = workflows["workflows"]
    for wf in deploy_wfs[:2]:
        wf_name = wf["name"]
        wf_id = wf["id"]
        print(f"  Workflow: {wf_name} (id={wf_id})")
        runs = api_get(f"actions/workflows/{wf_id}/runs?per_page=3")
        if runs and "workflow_runs" in runs:
            for run in runs["workflow_runs"][:2]:
                conclusion = run.get("conclusion") or "in_progress"
                status = run.get("status", "?")
                created = fmt_time(run["created_at"])
                branch = run["head_branch"]
                actor = run["actor"]["login"]
                new_flag = " [NEW]" if run["created_at"] >= cutoff_str else ""
                print(f"    Run #{run['run_number']}{new_flag} | {conclusion.upper()} | status={status} | branch={branch} | by {actor} | {created}")
                print(f"      {run['html_url']}")
        print()
else:
    print("  Failed to fetch workflows")

print("=== DONE ===")
