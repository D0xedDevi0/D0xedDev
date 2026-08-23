#!/usr/bin/env python3
import urllib.request, urllib.error, json, sys

with open('/opt/data/.git-credentials') as f:
    line = f.read().strip()
# Format: https://user:token@github.com
token = line.split('@')[0].rsplit(':', 1)[1]
headers = {
    'Authorization': f'Bearer {token}',
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'Hermes-Cron/1.0'
}
owner, repo = 'BasedNUKEM', 'D0XEDDEV'
base = f'https://api.github.com/repos/{owner}/{repo}'
results = {}

# 1. Open PRs
try:
    req = urllib.request.Request(f'{base}/pulls?state=open&per_page=20', headers=headers)
    with urllib.request.urlopen(req, timeout=15) as resp:
        prs = json.loads(resp.read())
    results['prs'] = []
    for pr in prs:
        dreq = urllib.request.Request(pr['url'], headers=headers)
        with urllib.request.urlopen(dreq, timeout=15) as dr:
            pd = json.loads(dr.read())
        results['prs'].append({
            'number': pr['number'], 'title': pr['title'], 'state': pr['state'],
            'created': pr['created_at'], 'author': pr['user']['login'],
            'mergeable': pd.get('mergeable'), 'mergeable_state': pd.get('mergeable_state','unknown'),
            'draft': pr['draft'], 'labels': [l['name'] for l in pr['labels']],
            'base_branch': pr['base']['ref'], 'head_branch': pr['head']['ref'],
            'url': pr['html_url']
        })
except urllib.error.HTTPError as e:
    results['prs'] = f'HTTP {e.code}: {e.reason}'
except Exception as e:
    results['prs'] = f'Error: {e}'

# 2. Workflow runs
try:
    req = urllib.request.Request(f'{base}/actions/runs?per_page=10', headers=headers)
    with urllib.request.urlopen(req, timeout=15) as resp:
        runs = json.loads(resp.read())
    results['workflows'] = []
    for run in runs.get('workflow_runs', []):
        results['workflows'].append({
            'name': run['name'], 'workflow_id': run['workflow_id'],
            'head_branch': run['head_branch'], 'head_sha': run['head_sha'][:7],
            'status': run['status'], 'conclusion': run['conclusion'],
            'created': run['created_at'], 'updated': run['updated_at'],
            'url': run['html_url'], 'event': run['event']
        })
except urllib.error.HTTPError as e:
    results['workflows'] = f'HTTP {e.code}: {e.reason}'
except Exception as e:
    results['workflows'] = f'Error: {e}'

# 3. Recent commits + checks
try:
    req = urllib.request.Request(f'{base}/commits?per_page=5', headers=headers)
    with urllib.request.urlopen(req, timeout=15) as resp:
        commits = json.loads(resp.read())
    results['recent_commits'] = []
    shas = []
    for c in commits:
        results['recent_commits'].append({
            'sha': c['sha'][:7], 'message': c['commit']['message'].split('\n')[0],
            'author': c['commit']['author']['name'], 'date': c['commit']['author']['date']
        })
        shas.append(c['sha'])
    if shas:
        creq = urllib.request.Request(f'{base}/commits/{shas[0]}/check-runs?per_page=50', headers=headers)
        with urllib.request.urlopen(creq, timeout=15) as cr:
            checks = json.loads(cr.read())
        results['latest_checks'] = []
        for cr2 in checks.get('check_runs', []):
            results['latest_checks'].append({
                'name': cr2['name'], 'status': cr2['status'],
                'conclusion': cr2['conclusion'], 'url': cr2.get('html_url','')
            })
except urllib.error.HTTPError as e:
    results['recent_commits'] = f'HTTP {e.code}: {e.reason}'
except Exception as e:
    results['recent_commits'] = f'Error: {e}'

# 4. Dependabot alerts
try:
    req = urllib.request.Request(f'{base}/dependabot/alerts?state=open&per_page=50', headers=headers)
    with urllib.request.urlopen(req, timeout=15) as resp:
        alerts = json.loads(resp.read())
    results['dependabot'] = []
    for a in alerts:
        if a['security_advisory']['severity'] in ('critical','high'):
            v = a['security_advisory'].get('vulnerabilities',[])
            pkg = v[0]['package']['name'] if v else 'unknown'
            eco = a.get('security_vulnerability',{}).get('package',{}).get('ecosystem','unknown')
            fp = a.get('security_vulnerability',{}).get('first_patched_version',{})
            fixed = fp.get('identifier','N/A') if fp else 'N/A'
            results['dependabot'].append({
                'package': pkg, 'severity': a['security_advisory']['severity'],
                'summary': a['security_advisory']['summary'],
                'cve': a['security_advisory'].get('cve_id','N/A'),
                'ghsa': a['security_advisory']['ghsa_id'],
                'ecosystem': eco, 'fixed_in': fixed,
                'url': a.get('html_url','')
            })
    if not results['dependabot']:
        results['dependabot'] = 'No critical/high severity alerts'
except urllib.error.HTTPError as e:
    results['dependabot'] = f'HTTP {e.code}: {"Not authorized for Dependabot alerts" if e.code in (401,403) else (f"Not enabled" if e.code==404 else e.reason)}'
except Exception as e:
    results['dependabot'] = f'Error: {e}'

print(json.dumps(results, indent=2))
