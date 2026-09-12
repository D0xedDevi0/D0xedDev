
import subprocess, json, re
from datetime import datetime, timezone, timedelta

with open('/opt/data/.git-credentials') as f:
    line = f.read().strip()
m = re.search(r'oauth:(.+)@github.com', line)
token = m.group(1)

REPO = 'D0xedDevi0/D0XEDDEV'

def gh_api(path):
    url = 'https://api.github.com/repos/' + REPO + '/' + path
    r = subprocess.run(
        ['curl', '-s', '-H', 'Authorization: Bearer ' + token,
         '-H', 'Accept: application/vnd.github.v3+json', url],
        capture_output=True, text=True, timeout=30
    )
    return json.loads(r.stdout)

now = datetime.now(timezone.utc)
t2h = now - timedelta(hours=2)

print('='*60)
print('1. OPEN PRs TARGETING main')
print('='*60)
prs = gh_api('pulls?state=open&base=main')
if not prs:
    print('   None')
else:
    for pr in prs:
        n = pr['number']
        t = pr['title']
        a = pr['user']['login']
        c = pr['created_at']
        d = 'DRAFT' if pr['draft'] else 'OPEN'
        u = pr['html_url']
        rvs = gh_api(f'pulls/{n}/reviews?per_page=5')
        rv_str = 'no reviews'
        rv_states = [rv['state'] for rv in rvs if rv.get('state') not in ('COMMENTED','PENDING',None)]
        if rv_states:
            rv_str = ', '.join(rv_states)
        chk = gh_api(f'commits/{pr["head"]["sha"]}/check-runs?per_page=5')
        cs = 'no checks'
        if 'check_runs' in chk and chk['check_runs']:
            crs = chk['check_runs']
            tot = len(crs)
            fail = sum(1 for x in crs if x.get('conclusion') in ('failure','cancelled','timed_out'))
            if fail:
                cs = f'{fail}/{tot} failing'
            else:
                cs = f'{tot}/{tot} passing'
        print(f'   #{n} | {t}')
        print(f'       Author: {a} | Status: {d} | Created: {c}')
        print(f'       Reviews: {rv_str} | Checks: {cs}')
        print(f'       {u}')
        print()

print('='*60)
print('2. RECENTLY MERGED/CLOSED (last 2h)')
print('='*60)
closed = gh_api('pulls?state=closed&sort=updated&direction=desc&per_page=10')
found = False
for pr in closed:
    upd = pr['updated_at']
    upd_dt = datetime.fromisoformat(upd.replace('Z','+00:00'))
    if upd_dt >= t2h:
        found = True
        n = pr['number']; t = pr['title']; a = pr['user']['login']
        m_at = pr.get('merged_at')
        s = f'MERGED ({m_at})' if m_at else 'CLOSED (no merge)'
        u = pr['html_url']
        print(f'   #{n} | {t} | {a} | {s}')
        print(f'       {u}')
        print()
if not found:
    print('   No PRs merged/closed in the last 2 hours.')
    print()

print('='*60)
print('3. LATEST WORKFLOW RUNS')
print('='*60)
wfs = gh_api('actions/workflows')
for wf in wfs.get('workflows', []):
    if 'deploy' in wf['name'].lower() or 'deploy' in wf['path'].lower():
        print(f'   Deploy workflow: {wf["name"]} (state: {wf["state"]})')
        print(f'       {wf["html_url"]}')

runs = gh_api('actions/runs?per_page=5').get('workflow_runs', [])
if runs:
    print()
    print(f'   Latest {len(runs)} runs:')
    for r in runs:
        wfn = r['name']; br = r['head_branch']; st = r['status']
        co = r.get('conclusion','unknown'); cr = r['created_at']; u = r['html_url']
        age = datetime.fromisoformat(cr.replace('Z','+00:00'))
        new_mark = ' <-- NEW' if age >= t2h else ''
        dep = ' [DEPLOY]' if 'deploy' in wfn.lower() else ''
        iss = ' [ISSUE]' if co in ('failure','cancelled','timed_out') else ''
        print(f'   {wfn}{dep}{iss} | {br}')
        print(f'       Status: {st} | Conclusion: {co} | {cr}{new_mark}')
        print(f'       {u}')
        print()
else:
    print('   No workflow runs found.')
    print()

print('='*60)
print('4. ALERT SUMMARY')
print('='*60)
alerts = []
now_local = datetime.now(timezone.utc)
for pr in prs if isinstance(prs, list) else []:
    cr = datetime.fromisoformat(pr['created_at'].replace('Z','+00:00'))
    age_h = (now_local - cr).total_seconds() / 3600
    if age_h > 24:
        alerts.append(f'   WARNING: PR #{pr["number"]} "{pr["title"]}" is {age_h:.0f}h old')
for r in runs:
    co = r.get('conclusion')
    if co in ('failure','cancelled','timed_out'):
        cr = datetime.fromisoformat(r['created_at'].replace('Z','+00:00'))
        if cr >= t2h:
            alerts.append(f'   FAIL: Workflow "{r["name"]}" {co} on {r["head_branch"]}')
if not alerts:
    print('   No actionable alerts. Everything looks quiet.')
else:
    for a in alerts:
        print(a)

print('='*60)
