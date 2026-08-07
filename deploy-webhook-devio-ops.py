#!/usr/bin/env python3
"""Deploy devio-ops webhook to Bankr via direct REST (bypasses buggy CLI).
Usage: python3 deploy-webhook-devio-ops.py [--rw]
  --rw: deploy with readOnly=false so the agent CAN execute writes
        (claims fees, transfers to allowedRecipients). Requires the config
        to set allowedRecipients; we keep it read-only by default.
"""
import json, sys, urllib.request, urllib.error

KEY = open('/opt/data/.bankr-api-key').read().strip()
API = 'https://api.bankr.bot'
CFG = json.load(open('/opt/data/D0XEDDEV/bankr.webhooks.json'))
SRC = open('/opt/data/D0XEDDEV/webhooks/devio-ops/index.ts').read()

readonly = '--rw' not in sys.argv
CFG['webhooks']['devio-ops']['readOnly'] = readonly
if not readonly:
    CFG['webhooks']['devio-ops']['allowedRecipients'] = {
        'evm': ['0x23129c0472172d75bed1e6dd061301796760ecd9'],  # Devio Agent / fee wallet
        'solana': [],
    }

body = json.dumps({
    'config': CFG,
    'bundles': [{'name': 'devio-ops', 'source': SRC}],
}).encode()

req = urllib.request.Request(
    f'{API}/webhooks/deploy',
    data=body,
    method='POST',
    headers={'X-API-Key': KEY, 'Content-Type': 'application/json'},
)
try:
    with urllib.request.urlopen(req, timeout=60) as r:
        out = json.loads(r.read())
        print('DEPLOYED:')
        for d in out.get('deployments', []):
            print(f"  {d['name']}  URL: {d['url']}  v{d.get('version')}")
        print('readOnly:', readonly)
except urllib.error.HTTPError as e:
    print('HTTP', e.code, e.read().decode()[:500])
