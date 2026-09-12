import urllib.request, json

token = open('/opt/data/.git-credentials').read().strip()
token = token.split('https://')[-1].split('@')[0].split(':')[-1]

REPO = 'D0xedDevi0/D0XEDDEV'
HEADERS = {
    'Authorization': f'Bearer {token}',
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'hermes-agent/1.0',
    'X-GitHub-Api-Version': '2022-11-28'
}

def gh_u(path):
    req = urllib.request.Request(f'https://api.github.com/repos/{REPO}{path}', headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())

# Get jobs for the most recent failed run
run_id = 30894910139
jobs = gh_u(f'/actions/runs/{run_id}/jobs')
for j in jobs.get('jobs', []):
    print(f'Job: {j["name"]}')
    print(f'  Status: {j["status"]}  Conclusion: {j.get("conclusion","?")}')
    print(f'  Runner: {j.get("runner_name","?")}  Labels: {j.get("runner_labels",[])}')
    if j.get('steps'):
        for s in j['steps']:
            print(f'  Step: {s["name"]} -> {s["status"]}/{s.get("conclusion","?")} (exit {s.get("exit_code","?")})')
    print(f'  URL: {j.get("html_url","")}')
    print()

# Also check if there's a workflow file that defines the broken workflow
print('=== WORKFLOW FILES ===')
workflows = gh_u('/actions/workflows')
for w in workflows.get('workflows', [])[:10]:
    print(f'  {w["name"]:40s} path={w["path"]:40s} state={w["state"]}')
