#!/usr/bin/env python3
"""Check GitHub PRs and workflow status for D0xedDevi0/D0XEDDEV."""
import json, urllib.request, urllib.error, os, sys
from datetime import datetime, timezone, timedelta

REPO = "D0xedDevi0/D0XEDDEV"
TOKEN = None

try:
    with open("/opt/data/.git-credentials") as f:
        line = f.read().strip()
        if "@github.com" in line and "oauth:" in line:
            TOKEN = line.split("oauth:")[1].split("@")[0]
except Exception:
    pass

if not TOKEN:
    print("ERROR: could not read GitHub token")
    sys.exit(1)

HEADERS = {
    "Authorization": f"token {TOKEN}",
    "Accept": "application/vnd.github.v3+json",
    "User-Agent": "hermes-agent-cron/1.0",
}

def gh_get(path):
    url = f"https://api.github.com/repos/{REPO}{path}"
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return {"_error": f"HTTP {e.code}", "_body": e.read().decode()[:300]}
    except Exception as e:
        return {"_error": str(e)}

print("=" * 72)
print("1. OPEN PULL REQUESTS (targeting main)")
print("=" * 72)

open_prs = gh_get("/pulls?state=open&base=main&per_page=20")
if isinstance(open_prs, dict) and open_prs.get("_error"):
    print(f"  API error: {open_prs}")
elif isinstance(open_prs, list):
    if not open_prs:
        print("  (no open PRs targeting main)")
    for pr in open_prs:
        num = pr["number"]
        title = pr["title"]
        author = pr["user"]["login"]
        created = pr["created_at"][:19].replace("T", " ")
        draft = "DRAFT" if pr.get("draft") else "OPEN"
        mergeable = pr.get("mergeable_state", "unknown")
        labels = ",".join(l["name"] for l in pr.get("labels", []))
        print(f"  #{num} {draft} | {title[:100]}")
        print(f"       Author: {author} | Created: {created} | Mergeability: {mergeable}")
        print(f"       Labels: {labels or '(none)'}")
        print(f"       URL: {pr['html_url']}")
        print()
else:
    print(f"  Unexpected: {json.dumps(open_prs, indent=2)[:200]}")

print("=" * 72)
print("2. RECENTLY CLOSED/MERGED PRs (last 2 hours)")
print("=" * 72)

cutoff = datetime.now(timezone.utc) - timedelta(hours=2)
closed_prs = gh_get("/pulls?state=closed&sort=updated&direction=desc&per_page=15")

if isinstance(closed_prs, dict) and closed_prs.get("_error"):
    print(f"  API error: {closed_prs}")
elif isinstance(closed_prs, list):
    found = False
    for pr in closed_prs:
        merged = pr.get("merged_at")
        closed = pr.get("closed_at")
        ts_str = merged or closed or pr.get("updated_at", "")
        if not ts_str:
            continue
        ts_dt = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
        if ts_dt < cutoff:
            continue
        found = True
        action = "MERGED" if merged else "CLOSED"
        merger = f" by {pr.get('merged_by', {}).get('login', '?')}" if merged else ""
        print(f"  #{pr['number']} {action}{merger}")
        print(f"       Title: {pr['title'][:90]}")
        print(f"       Author: {pr['user']['login']} | When: {ts_str[:19]}")
        print(f"       URL: {pr['html_url']}")
        print()
    if not found:
        print("  (none in the last 2 hours)")
else:
    print(f"  Unexpected: {json.dumps(closed_prs, indent=2)[:200]}")

print("=" * 72)
print("3. DEPLOY — VPS PRODUCTION (latest runs)")
print("=" * 72)

workflows = gh_get("/actions/workflows")
deploy_wf_id = None
if isinstance(workflows, dict) and "workflows" in workflows:
    for wf in workflows["workflows"]:
        if "deploy" in wf["name"].lower() and "vps" in wf["name"].lower():
            deploy_wf_id = wf["id"]
            print(f"  Found workflow: {wf['name']} (id={wf['id']})")
            break

if deploy_wf_id:
    runs = gh_get(f"/actions/workflows/{deploy_wf_id}/runs?per_page=5")
    if isinstance(runs, dict) and "workflow_runs" in runs:
        for run in runs["workflow_runs"]:
            created = run["created_at"][:19].replace("T", " ")
            updated = run.get("updated_at", "")[:19].replace("T", " ")
            conclusion = run.get("conclusion", "in_progress") or "in_progress"
            status = run["status"]
            branch = run["head_branch"]
            trig = run.get("triggering_actor", {}).get("login", "?")
            print(f"  Run #{run['run_number']} | {branch} | status={status} | conclusion={conclusion}")
            print(f"       Triggered by: {trig} | Created: {created} | Updated: {updated}")
            print(f"       URL: {run['html_url']}")
            print()
    else:
        print(f"  (no runs or error)")
else:
    print("  (Deploy VPS Production workflow not found)")

print("=" * 72)
print("4. RECENT CI ACTIVITY (last 10 completed runs, any workflow)")
print("=" * 72)
all_runs = gh_get("/actions/runs?per_page=10&status=completed")
if isinstance(all_runs, dict) and "workflow_runs" in all_runs:
    count = 0
    for run in all_runs["workflow_runs"]:
        updated = run.get("updated_at", "")
        wf_name = run.get("name", run.get("workflow_name", "?"))[:40]
        conclusion = run.get("conclusion", "?")
        branch = run["head_branch"]
        actor = run.get("triggering_actor", {}).get("login", "?")
        created = run.get("created_at", "")[:19]
        print(f"  [{wf_name}] #{run['run_number']} {branch} -> {conclusion} by {actor} at {created}")
        count += 1
    if count == 0:
        print("  (no completed activity)")
else:
    print(f"  (could not fetch)")

