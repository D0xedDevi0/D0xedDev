#!/usr/bin/env python3
"""Check GitHub PRs and workflow status for BasedNUKEM/D0XEDDEV."""
import json, os, sys
from urllib.request import Request, urlopen

TOKEN = os.environ.get("GH_TOKEN")
if not TOKEN:
    print("ERROR: GH_TOKEN not set")
    sys.exit(1)

HEADERS = {
    "Authorization": f"token {TOKEN}",
    "Accept": "application/vnd.github.v3+json",
    "User-Agent": "hermes-cron/1.0",
}

REPO = "BasedNUKEM/D0XEDDEV"
BASE = "https://api.github.com/repos"

def api(path):
    req = Request(f"{BASE}/{REPO}/{path}", headers=HEADERS)
    with urlopen(req, timeout=15) as resp:
        return json.loads(resp.read())

# 1. Open PRs targeting main
print("=" * 60)
print("1. OPEN PRs TARGETING main")
print("=" * 60)
open_prs = api("pulls?state=open&base=main")
if open_prs:
    for pr in open_prs:
        num = pr["number"]
        title = pr["title"]
        author = pr["user"]["login"]
        created = pr["created_at"][:19]
        draft = "DRAFT" if pr["draft"] else "OPEN"
        url = pr["html_url"]
        try:
            reviews_req = Request(f"{BASE}/{REPO}/pulls/{num}/reviews?per_page=5", headers=HEADERS)
            with urlopen(reviews_req, timeout=10) as rr:
                reviews = json.loads(rr.read())
            last_review_state = "no reviews"
            if reviews:
                last_review_state = reviews[-1]["state"]
        except Exception:
            last_review_state = "unknown"
        try:
            checks_req = Request(f"{BASE}/{REPO}/commits/{pr['head']['sha']}/check-runs?per_page=5", headers=HEADERS)
            with urlopen(checks_req, timeout=10) as cr:
                checks = json.loads(cr.read())
            ci_statuses = set()
            for c in checks.get("check_runs", []):
                ci_statuses.add(c.get("conclusion") or c.get("status"))
            ci_str = ", ".join(sorted(ci_statuses)) if ci_statuses else "no checks"
        except Exception:
            ci_str = "unknown"

        print(f"  #{num} | {title}")
        print(f"       Author: @{author}  |  Created: {created}")
        print(f"       Status: {draft}  |  Reviews: {last_review_state}")
        print(f"       CI: {ci_str}")
        print(f"       URL: {url}")
        print()
else:
    print("  No open PRs targeting main.\n")

# 2. Recently merged/closed (last 2 hours)
print("=" * 60)
print("2. PRs MERGED/CLOSED in last 2 hours")
print("=" * 60)
from datetime import datetime, timezone, timedelta
cutoff = datetime.now(timezone.utc) - timedelta(hours=2)
cutoff_str = cutoff.strftime("%Y-%m-%dT%H:%M:%SZ")

closed_prs = api("pulls?state=closed&sort=updated&direction=desc&per_page=10")
found = False
for pr in closed_prs:
    closed_at = pr.get("closed_at") or ""
    merged_at = pr.get("merged_at") or ""
    if not closed_at:
        continue
    if closed_at < cutoff_str and merged_at < cutoff_str:
        break
    found = True
    merged_label = "MERGED" if merged_at else "CLOSED"
    print(f"  #{pr['number']} | {pr['title']}")
    print(f"       Author: @{pr['user']['login']}")
    print(f"       Action: {merged_label}  |  Closed: {closed_at[:19]}")
    if merged_at:
        print(f"       Merged: {merged_at[:19]}")
    print(f"       URL: {pr['html_url']}")
    print()

if not found:
    print("  No PRs merged or closed in the last 2 hours.\n")

# 3. Find the VPS Deploy workflow
print("=" * 60)
print("3. LATEST VPS PRODUCTION DEPLOY")
print("=" * 60)
workflows = api("actions/workflows")
deploy_workflow = None
for wf in workflows.get("workflows", []):
    name_lower = (wf["name"] + " " + wf["path"]).lower()
    if "deploy" in name_lower and "vps" in name_lower:
        deploy_workflow = wf
        break
    if "deploy" in name_lower and "production" in name_lower:
        deploy_workflow = wf
        break
    if "deploy" in name_lower:
        deploy_workflow = wf

if deploy_workflow:
    wf_id = deploy_workflow["id"]
    wf_name = deploy_workflow["name"]
    print(f"  Found workflow: {wf_name} (ID: {wf_id})")
    runs = api(f"actions/workflows/{wf_id}/runs?per_page=5&status=completed")
    if runs.get("workflow_runs"):
        latest = runs["workflow_runs"][0]
        created = latest["created_at"][:19]
        conclusion = latest["conclusion"]
        branch = latest["head_branch"]
        trigger = latest["event"]
        run_url = latest["html_url"]
        print(f"  Latest completed run:")
        print(f"       Branch: {branch}  |  Trigger: {trigger}")
        print(f"       Created: {created}")
        print(f"       Conclusion: {conclusion}")
        print(f"       URL: {run_url}")

        recent_failures = []
        for run in runs["workflow_runs"]:
            if run["created_at"] >= cutoff_str and run["conclusion"] in ("failure", "cancelled", "timed_out"):
                recent_failures.append(run)
        if recent_failures:
            print(f"\n  ALERT: {len(recent_failures)} recent failed/cancelled deploy run(s):")
            for r in recent_failures:
                print(f"       - {r['conclusion']} on {r['head_branch']} at {r['created_at'][:19]}: {r['html_url']}")
    else:
        print("  No completed runs found.")
else:
    print("  No workflow matching 'deploy' found. Listing all workflows:")
    for wf in workflows.get("workflows", []):
        print(f"    {wf['id']}: {wf['name']} ({wf['path']}) [{wf['state']}]")
    print("\n  Falling back: checking recent workflow runs for deploy activity...")
    all_runs = api("actions/runs?per_page=10&status=completed")
    for run in all_runs.get("workflow_runs", []):
        name = run.get("name", run.get("display_title", "unknown"))
        if "deploy" in name.lower() or "deploy" in (run.get("path","")).lower():
            print(f"    Run: {name} | branch={run['head_branch']} | conclusion={run['conclusion']} | {run['created_at'][:19]}")
            print(f"         {run['html_url']}")

print()
print("=" * 60)
print("MONITOR RUN: " + datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%SZ"))
print("=" * 60)
