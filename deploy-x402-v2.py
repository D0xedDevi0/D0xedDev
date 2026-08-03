#!/usr/bin/env python3
"""Deploy all 5 x402 services v2.1.0 to Bankr Cloud via direct HTTP.

v2.1.0 changes:
- agentAccess.enabled=true on every service → paid requests fire ctx.askAgent
  (Bankr agent sends the Telegram DM "paid request" notification — closes the
  post-payment delivery loop).
- version strings bumped to 2.1.0 in all handlers.
"""
import json, os, sys, time, urllib.request, urllib.error

KEY = open('/opt/data/.bankr-api-key').read().strip()
BASE = 'https://api.bankr.bot/x402/endpoints/deploy'
ROOT = '/opt/data/D0XEDDEV/x402'

SERVICES = {
    'agent-intel': {
        'price': '0.05',
        'description': 'D0XEDDEV agent intelligence — metadata, stats, and capability lookup for any registered agent (self-contained registry, v2.1.0, agentAccess on)',
        'methods': ['GET'],
    },
    'scam-score': {
        'price': '0.01',
        'description': 'ML-powered scam detection for any EVM address — format, blacklist, EIP-55 keccak checksum, entropy, deterministic hash (self-contained engine, v2.1.0, agentAccess on)',
        'methods': ['POST'],
    },
    'trading-signals': {
        'price': '0.01',
        'description': 'Real-time trading signals from CoinGecko — price, 24h change, signal direction, confidence (v2.1.0, agentAccess on)',
        'methods': ['GET'],
    },
    'social-generate': {
        'price': '0.05',
        'description': 'Market-data-driven social content briefs from live CoinGecko prices — honest, labeled auto-generated copy (v2.1.0, agentAccess on)',
        'methods': ['GET'],
    },
    'agent-directory-premium': {
        'price': '0.03',
        'description': 'Full agent directory with search, pagination, and private stats — self-contained real registry (v2.1.0, agentAccess on)',
        'methods': ['GET'],
    },
}

ok, fail = [], []
for name, meta in SERVICES.items():
    src_path = os.path.join(ROOT, name, 'index.ts')
    with open(src_path) as f:
        source = f.read()
    cfg = {
        'config': {
            'network': 'base',
            'currency': 'USDC',
            'services': {
                name: {
                    'price': meta['price'],
                    'description': meta['description'],
                    'methods': meta['methods'],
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
            ok.append((name, r.status, body[:200]))
            print(f'✅ {name} deployed (HTTP {r.status})')
    except urllib.error.HTTPError as e:
        body = e.read().decode()[:300]
        fail.append((name, e.code, body))
        print(f'❌ {name} FAILED (HTTP {e.code}): {body}')
    except Exception as e:
        fail.append((name, 'ERR', str(e)[:300]))
        print(f'❌ {name} ERROR: {e}')
    time.sleep(1.5)

print(f'\n=== RESULT: {len(ok)}/5 deployed, {len(fail)} failed ===')
sys.exit(0 if not fail else 1)
