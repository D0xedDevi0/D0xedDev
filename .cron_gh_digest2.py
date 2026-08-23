#!/usr/bin/env python3
import urllib.request, urllib.error, json

with open('/opt/data/.git-credentials') as f:
    line = f.read().strip()
token = line.split('@')[0].rsplit(':', 1)[1]
headers = {
    'Authorization': f'Bearer {token}',
    'Accept': 'application/vnd.github.v3+json, application/vnd.github.v3.star+json',
    'User-Agent': 'Hermes-Cron/1.0'
}

owner, repo = 'BasedNUKEM', 'D0XEDDEV'
base = f'https://api.github.com/repos/{owner}/{repo}'

# Get workflow run jobs for the latest run (run ID 31451230220)
jobs_url = f'{base}/actions/runs/31451230220/jobs?per_page=50'
try:
    req = urllib.request.Request(jobs_url, headers=headers)
    with urllib.request.urlopen(req, timeout=15) as resp:
        jobs = json.loads(resp.read())
    failed_steps = []
    for job in jobs.get('jobs', []):
        for step in job.get('steps', []):
            if step.get('conclusion') == 'failure':
                failed_steps.append({
                    'job_name': job['name'],
                    'step_name': step['name'],
                    'status': step['status'],
                    'conclusion': step['conclusion'],
                    'number': step['number']
                })
    if not failed_steps:
        # Check if the whole run failed at startup
        print(f"Run status: {jobs.get('total_count', 0)} jobs, conclusions: {[j['conclusion'] for j in jobs.get('jobs', [])]}")
        for j in jobs.get('jobs', []):
            print(f"Job: {j['name']} status={j['status']} conclusion={j['conclusion']}")
            for s in j.get('steps', []):
                print(f"  Step {s['number']}: {s['name']} status={s['status']} conclusion={s.get('conclusion','N/A')}")
    else:
        print("Failed steps:", json.dumps(failed_steps, indent=2))
except Exception as e:
    print(f"Error fetching jobs: {e}")

# Also check SelfHostedProbe failure
try:
    req2 = urllib.request.Request(f'{base}/actions/runs/31450098389/jobs?per_page=50', headers=headers)
    with urllib.request.urlopen(req2, timeout=15) as resp2:
        jobs2 = json.loads(resp2.read())
    print("\n--- SelfHostedProbe run jobs ---")
    for j in jobs2.get('jobs', []):
        print(f"Job: {j['name']} status={j['status']} conclusion={j['conclusion']}")
        for s in j.get('steps', []):
            print(f"  Step {s['number']}: {s['name']} status={s['status']} conclusion={s.get('conclusion','N/A')}")
except Exception as e:
    print(f"Error: {e}")
