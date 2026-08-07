#!/usr/bin/env python3
"""Set DEVIO_WEBHOOK_SECRET on Bankr webhooks (shared env) via direct REST.
Generates a random secret, stores it locally, deploys it encrypted.
Usage: python3 set-webhook-secret.py
"""
import json, os, secrets, urllib.request, urllib.error

KEY = open('/opt/data/.bankr-api-key').read().strip()
API = 'https://api.bankr.bot'
SECRET_FILE = '/opt/data/.devio-webhook-secret'

# Rotate: always regenerate unless one exists
if os.path.exists(SECRET_FILE) and os.environ.get('ROTATE') != '1':
    secret = open(SECRET_FILE).read().strip()
    print('using existing secret (ROTATE=1 to rotate)')
else:
    secret = secrets.token_hex(32)
    open(SECRET_FILE, 'w').write(secret + '\n')
    os.chmod(SECRET_FILE, 0o600)
    print('generated new secret')

body = json.dumps({'vars': {'DEVIO_WEBHOOK_SECRET': secret}}).encode()
req = urllib.request.Request(
    f'{API}/webhooks/env', data=body, method='POST',
    headers={'X-API-Key': KEY, 'Content-Type': 'application/json'},
)
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        print('ENV SET OK:', r.status)
except urllib.error.HTTPError as e:
    print('HTTP', e.code, e.read().decode()[:400])
