#!/usr/bin/env python3
"""GitHub daily digest for D0xedDevi0/D0XEDDEV."""

import urllib.request, urllib.error, urllib.parse
import json, sys, os

# Grab token from git credential store
token = open('/opt/data/.git-credentials').read().strip()
token = token.split('https://')[-1].split('@')[0].split(':')[-1]
os.environ['GITHUB_TOKEN'] = token

REPO = 'D0xedDevi0/D0XEDDEV'
HEADERS = {
    'Authorization': f'Bearer {token}',
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'hermes-agent/1.0',
    'X-GitHub-Api-Version': '2022-11-28'
}

def gh(path, params=None):
    url = f'https://api.github.com/repos/{REPO}{path}'
    if params:
        url += '?' + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            body = r.read().decode()
            return json.loads(body), r.status
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        try:
            detail = json.loads(body)
        except:
            detail = body
        return detail, e.code

results = []
results.append("=" * 60)
results.append("DAILY GITHUB DIGEST — D0xedDevi0/D0XEDDEV")
results.append("=" * 60)

# ── 1. Open Pull Requests ──────────────────────────────────────
results.append("\n[1] OPEN PULL REQUESTS")
prs, pr_status = gh('/pulls', {'state': 'open', 'per_page': 30})
if pr_status == 200:
    if not prs:
        results.append("  No open PRs.")
    for pr in prs:
        draft = ' [DRAFT]' if pr.get('draft') else ''
        results.append(f"  #{pr['number']} {pr['title']}{draft}")
        results.append(f"      Author: {pr['user']['login']}  "
                       f"Branch: {pr['head']['ref']} -> {pr['base']['ref']}")
        mergeable = pr.get('mergeable')
        merge_state = pr.get('mergeable_state')
        results.append(f"      Mergeable: {mergeable}  State: {merge_state}")
        results.append(f"      Created: {pr['created_at'][:10]}  "
                       f"Updated: {pr['updated_at'][:10]}")

        # Check CI for each PR
        if pr.get('head', {}).get('sha'):
            pr_sha = pr['head']['sha']
            checks, ch_status = gh(f'/commits/{pr_sha}/check-runs',
                                   {'per_page': 20})
            if ch_status == 200 and checks.get('check_runs'):
                ok = [c for c in checks['check_runs']
                      if c['conclusion'] == 'success']
                fails = [c for c in checks['check_runs']
                         if c['conclusion'] in ('failure', 'cancelled',
                                                'timed_out', 'action_required')]
                pending = [c for c in checks['check_runs']
                           if c['conclusion'] in (None, 'pending', 'neutral')]
                if fails:
                    results.append(f"      CI: {len(ok)} ok, "
                                   f"{len(fails)} FAILED, {len(pending)} pending")
                    for f in fails:
                        results.append(f"        ❌ {f['name']} ({f['conclusion']})")
                else:
                    results.append(f"      CI: {len(ok)} ok, "
                                   f"{len(pending)} pending — no failures")
            else:
                results.append(f"      CI: unavailable (status {ch_status})")
        results.append("")
else:
    results.append(f"  Pulls endpoint: {pr_status} — "
                   f"{prs.get('message', str(prs)[:150])}")

# ── 2. Latest Workflow Runs ────────────────────────────────────
results.append("\n[2] LATEST WORKFLOW RUNS (main)")
runs, r_status = gh('/actions/runs', {'per_page': 10, 'branch': 'main'})
if r_status == 200:
    for r in runs.get('workflow_runs', []):
        status = r['status']
        conclusion = r.get('conclusion', 'pending')
        icon = {'success': '✅', 'failure': '❌', 'cancelled': '⛔',
                'timed_out': '⏰', 'pending': '⏳', 'in_progress': '🔄'}.get(
                    conclusion or status, '❓')
        results.append(f"  {icon} {r['name']} (#{r['run_number']}) "
                       f"— {status}/{conclusion}")
        results.append(f"      Commit: {r['head_sha'][:8]}  "
                       f"Trigger: {r['event']}  "
                       f"Created: {r['created_at'][:16]}")
        results.append(f"      URL: {r.get('html_url', '')}")
else:
    results.append(f"  Workflow runs endpoint: {r_status} — "
                   f"{runs.get('message', str(runs)[:150])}")

# ── 3. Failed Checks (all branches) ────────────────────────────
results.append("\n[3] FAILED CHECKS (across recent runs)")
failed, f_status = gh('/commits/main/check-runs',
                       {'per_page': 30, 'filter': 'latest'})
if f_status == 200:
    failures = [c for c in failed.get('check_runs', [])
                if c['conclusion'] in ('failure', 'cancelled', 'timed_out')]
    if failures:
        for f in failures:
            results.append(f"  ❌ {f['name']} ({f['conclusion']})")
            results.append(f"      App: {f['app']['name']}  "
                           f"SHA: {f['head_sha'][:8]}")
            # Try annotations
            if f.get('output', {}).get('annotations_url'):
                ann_path = f['output']['annotations_url'].replace(
                    f'https://api.github.com/repos/{REPO}', '')
                ann, a_status = gh(ann_path)
                if a_status == 200 and ann:
                    for a in ann[:5]:
                        loc = f"{a.get('path','?')}:{a.get('start_line','?')}"
                        results.append(f"      [{loc}] {a['message'][:200]}")
                else:
                    results.append(f"      URL: {f.get('details_url', '')}")
            else:
                results.append(f"      URL: {f.get('details_url', '')}")
    else:
        results.append("  ✅ No recent failures on main.")
else:
    results.append(f"  Check runs endpoint: {f_status} — "
                   f"{failed.get('message', str(failed)[:150])}")

# ── 4. Recent Commits (main) ───────────────────────────────────
results.append("\n[4] RECENT COMMITS (main)")
commits, c_status = gh('/commits', {'per_page': 10, 'sha': 'main'})
if c_status == 200:
    for c in commits:
        msg = c['commit']['message'].split('\n')[0]
        sha = c['sha'][:8]
        author = c['commit']['author']['name']
        date = c['commit']['author']['date'][:10]
        committer = c.get('committer', {}).get('login', '?')
        results.append(f"  {sha} {author} ({date}) [{committer}]: {msg}")
else:
    results.append(f"  Commits endpoint: {c_status} — "
                   f"{commits.get('message', str(commits)[:150])}")

# ── 5. Dependabot Alerts ───────────────────────────────────────
results.append("\n[5] DEPENDABOT ALERTS (critical/high)")
alerts, a_status = gh('/dependabot/alerts',
                       {'per_page': 30, 'state': 'open'})
if a_status == 200:
    critical = [a for a in alerts
                if a.get('security_advisory', {}).get('severity')
                in ('critical', 'high')]
    if critical:
        for a in critical:
            adv = a['security_advisory']
            pkg = adv.get('vulnerable_package_name', 'unknown')
            sev = adv.get('severity', 'unknown')
            cve = adv.get('cve', 'no CVE')
            summary = adv.get('summary', '')[:150]
            results.append(f"  [{sev.upper()}] {cve} — {pkg}")
            results.append(f"    {summary}")
            results.append(f"    GHSA: {adv.get('ghsa_id', '')}")
    else:
        results.append(f"  ✅ No critical/high alerts. "
                       f"Total open: {len(alerts)}")
        if alerts:
            results.append("  Lower-severity open alerts:")
            for a in alerts[:5]:
                adv = a.get('security_advisory', {})
                results.append(f"    [{adv.get('severity','?')}] "
                               f"{adv.get('cve','no CVE')} — "
                               f"{adv.get('vulnerable_package_name','?')}")
else:
    results.append(f"  Dependabot alerts endpoint: {a_status} — "
                   f"{alerts.get('message', str(alerts)[:150])}")

results.append("\n" + "=" * 60)
results.append("END OF DIGEST")
results.append("=" * 60)
print('\n'.join(results))
