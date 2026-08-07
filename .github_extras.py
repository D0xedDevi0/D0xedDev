import urllib.request, urllib.error, urllib.parse, json

token = open('/opt/data/.git-credentials').read().strip()
token = token.split('https://')[-1].split('@')[0].split(':')[-1]

REPO = 'BasedNUKEM/D0XEDDEV'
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
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())

# Check workflow name for run #417
run = gh('/actions/runs/30894910139')
print(f'Workflow name: {run.get("name","?")}')
print(f'Workflow path: {run.get("path","?")}')
print(f'Conclusion: {run.get("conclusion","?")}')
print(f'Status: {run.get("status","?")}')
print(f'Head branch: {run.get("head_branch","?")}')
if run.get('head_commit'):
    print(f'Head commit msg: {run["head_commit"]["message"][:100]}')

# Check recent commits on non-main branches
print()
print('=== RECENT COMMITS (non-main branches) ===')
branches = gh('/branches', {'per_page': 20})
for b in branches:
    name = b['name']
    sha = b['commit']['sha'][:8]
    if name != 'main':
        try:
            c = gh(f'/commits/{sha}')
            msg = c['commit']['message'].split('\n')[0][:80]
            date = c['commit']['author']['date'][:10]
            author = c['commit']['author']['name']
            print(f'  {name:40s} {sha} {author} ({date}): {msg}')
        except:
            print(f'  {name:40s} {sha}  (error)')

# Workflow attempts info for the last failed runs
print()
print('=== LAST FAILED WORKFLOW JOBS ===')
jobs, _ = json.loads(urllib.request.urlopen(
    urllib.request.Request(
        f'https://api.github.com/repos/{REPO}/actions/runs/30894910139/jobs',
        headers=HEADERS)).read()), None
for j in jobs.get('jobs', [])[:5]:
    print(f'  {j["name"]}: {j["status"]}/{j.get("conclusion","?")}')
    step = j.get('steps', [])
    if step:
        last = step[-1]
        print(f'    Last step: {last["name"]} -> {last.get("conclusion","?")}')
    if j.get('conclusion') == 'failure':
        print(f'    URL: {j.get("html_url","")}')
