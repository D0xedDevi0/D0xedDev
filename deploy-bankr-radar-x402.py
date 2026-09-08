#!/usr/bin/env python3
"""Deploy the bankr-radar x402 service (single service) to Bankr Cloud."""
import json, sys, urllib.request, urllib.error

KEY = open('/opt/data/.bankr-api-key').read().strip()
BASE = 'https://api.bankr.bot/x402/endpoints/deploy'
SRC = '/opt/data/D0XEDDEV/x402/bankr-radar/index.ts'

name = 'bankr-radar'
source = open(SRC).read()
cfg = {
    'config': {
        'network': 'base',
        'currency': 'USDC',
        'services': {
            name: {
                'price': '0.01',
                'description': 'Bankr Club Radar — ranked live Bankr token launches by unclaimed 30d fees, merged with DexScreener price/volume/marketcap. Filters: chain, limit, gainers (v1.0.0, agentAccess on)',
                'methods': ['GET'],
                'agentAccess': {'enabled': True},
            }
        },
    },
    'bundles': [{'name': name, 'source': source}],
}
req = urllib.request.Request(BASE, data=json.dumps(cfg).encode(),
    headers={'X-API-Key': KEY, 'Content-Type': 'application/json'}, method='POST')
try:
    with urllib.request.urlopen(req, timeout=90) as r:
        body = r.read().decode()
        print(f'✅ {name} deployed (HTTP {r.status})')
        print(body[:400])
except urllib.error.HTTPError as e:
    body = e.read().decode()[:400]
    print(f'❌ {name} FAILED (HTTP {e.code}): {body}')
    sys.exit(1)
