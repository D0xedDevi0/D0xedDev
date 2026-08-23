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

# Get combined status for latest commit
sha = '0ff94b6'  # latest commit
try:
    req = urllib.request.Request(f'{base}/commits/{sha}/status', headers=headers)
    with urllib.request.urlopen(req, timeout=15) as resp:
        status = json.loads(resp.read())
    print(f"Commit {sha}:")
    print(f"  State: {status.get('state')}")
    print(f"  Total statuses: {status.get('total_count')}")
    for s in status.get('statuses', []):
        print(f"  - [{s['state']}] {s['context']}: {s.get('description','')}")
except Exception as e:
    print(f"Error: {e}")

# Also check commit check-runs
try:
    req = urllib.request.Request(f'{base}/commits/{sha}/check-runs?per_page=50', headers=headers)
    with urllib.request.urlopen(req, timeout=15) as resp:
        checks = json.loads(resp.read())
    print(f"\nCheck runs count: {checks.get('total_count')}")
    for cr in checks.get('check_runs', []):
        print(f"  [{cr['conclusion']}] {cr['name']} ({cr['status']})")
except Exception as e:
    print(f"Error: {e}")

# Also check the workflow file that's deleted
print("\n--- Checking workflow files ---")
try:
    req = urllib.request.Request(f'{base}/contents/.github/workflows', headers=headers)
    with urllib.request.urlopen(req, timeout=15) as resp:
        files = json.loads(resp.read())
    for f in files:
        print(f"  {f['name']} type={f['type']} size={f['size']}")
except Exception as e:
    print(f"Error: {e}")
