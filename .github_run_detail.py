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

run = gh_u('/actions/runs/30894910139')
print('=== RUN DETAILS #417 ===')
for k in ['id','name','display_title','head_branch','status','conclusion','event',
          'workflow_id','runner_group_name','run_attempt','created_at','updated_at',
          'started_at','html_url']:
    print(f'  {k}: {run.get(k)}')
print(f'  reference: {run.get("head_repository")}')
print(f'  workflow built: {run.get("workflow_sha")}')

# Check the probe-selfhosted workflow (the diagnostic one)
print()
print('=== SelfHostedProbe workflow recent runs ===')
routes = gh_u('/actions/runs', {'per_page': 5, 'workflow': 'probe-selfhosted.yml'})
for r in routes.get('workflow_runs', []):
    print(f'  #{r["id"]} {r["name"]} status={r["status"]} conclusion={r.get("conclusion")} '
          f'event={r["event"]} created={r["created_at"][:16]}')

# Check the CI Gate workflow runs
print()
print('=== CI Gate workflow recent runs ===')
ci = gh_u('/actions/runs', {'per_page': 5, 'workflow': 'ci-gate.yml'})
for r in ci.get('workflow_runs', []):
    print(f'  #{r["id"]} name={r["name"]} status={r["status"]} conclusion={r.get("conclusion")} '
          f'event={r["event"]} created={r["created_at"][:16]}')
