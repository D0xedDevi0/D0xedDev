import urllib.request, urllib.parse, json

token = open('/opt/data/.git-credentials').read().strip()
token = token.split('https://')[-1].split('@')[0].split(':')[-1]

REPO = 'D0xedDevi0/D0XEDDEV'
HEADERS = {
    'Authorization': f'Bearer {token}',
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'hermes-agent/1.0',
    'X-GitHub-Api-Version': '2022-11-28'
}

def gh_u(path, params=None):
    url = f'https://api.github.com/repos/{REPO}{path}'
    if params:
        url += '?' + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())

# Check the SelfHostedProbe workflow
print('=== SelfHostedProbe recent runs ===')
routes = gh_u('/actions/runs', {'per_page': 5, 'workflow': 'probe-selfhosted.yml'})
for r in routes.get('workflow_runs', []):
    print(f'  #{r["id"]} name={r["name"]} status={r["status"]} conclusion={r.get("conclusion")} '
          f'event={r["event"]} created={r["created_at"][:16]}')

# CI Gate runs
print()
print('=== CI Gate recent runs ===')
ci = gh_u('/actions/runs', {'per_page': 5, 'workflow': 'ci-gate.yml'})
for r in ci.get('workflow_runs', []):
    print(f'  #{r["id"]} name={r["name"]:30s} status={r["status"]} conclusion={r.get("conclusion")} '
          f'event={r["event"]} created={r["created_at"][:16]}')

# Deploy runs
print()
print('=== Deploy-VPS recent runs ===')
deploy = gh_u('/actions/runs', {'per_page': 5, 'workflow': 'deploy-vps.yml'})
for r in deploy.get('workflow_runs', []):
    print(f'  #{r["id"]} name={r["name"]:30s} status={r["status"]} conclusion={r.get("conclusion")} '
          f'event={r["event"]} created={r["created_at"][:16]}')

# The workflow_id=255955283 - what workflow is that?
print()
print(f'=== Workflow ID 255955283 ===')
w = gh_u('/actions/workflows/255955283')
print(f'  Name: {w.get("name")}  Path: {w.get("path")}  State: {w.get("state")}')
