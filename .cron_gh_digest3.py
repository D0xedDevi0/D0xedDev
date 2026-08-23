import urllib.request, urllib.error, json

with open('/opt/data/.git-credentials') as f:
    line = f.read().strip()
token = line.split('@')[0].rsplit(':', 1)[1]
headers = {
    'Authorization': f'Bearer {token}',
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'Hermes-Cron/1.0'
}

owner, repo = 'BasedNUKEM', 'D0XEDDEV'
base = f'https://api.github.com/repos/{owner}/{repo}'

# Get detailed info about the two most recent distinct workflow runs
for run_id in ['31451230220', '31450098389']:
    try:
        req = urllib.request.Request(f'{base}/actions/runs/{run_id}', headers=headers)
        with urllib.request.urlopen(req, timeout=15) as resp:
            run = json.loads(resp.read())
        print(f"--- Run {run_id}: {run.get('name','')} ---")
        print(f"  Event: {run.get('event')}")
        print(f"  Status: {run.get('status')} / Conclusion: {run.get('conclusion')}")
        print(f"  Head branch: {run.get('head_branch')}")
        print(f"  Head SHA: {run.get('head_commit',{}).get('id','N/A')[:7] if run.get('head_commit') else run.get('head_sha','N/A')[:7]}")
        print(f"  Created: {run.get('created_at')}")
        print(f"  Run started: {run.get('run_started_at')}")
        print(f"  Trigger actor: {run.get('triggering_actor',{}).get('login','N/A')}")
        # The reason for failure might be in display_title or other fields
        print(f"  Display title: {run.get('display_title','N/A')}")
        # Check workflow resource
        wf_url = run.get('workflow_url','')
        if wf_url:
            wf_req = urllib.request.Request(wf_url, headers=headers)
            with urllib.request.urlopen(wf_req, timeout=15) as wf_resp:
                wf = json.loads(wf_resp.read())
            print(f"  Workflow file: {wf.get('path','N/A')}")
            print(f"  Workflow state: {wf.get('state','N/A')}")
        print()
    except Exception as e:
        print(f"--- Run {run_id} Error: {e} ---\n")
