#!/usr/bin/env python3
"""Test devio-ops webhook: unsigned → 401; signed → agent prompt triggered."""
import hashlib, hmac, json, os, urllib.request, urllib.error

URL = 'https://webhooks.bankr.bot/u/0xf8f96d9801b27046c6fbf662ba3a3b4baa68de83/devio-ops'
secret = open('/opt/data/.devio-webhook-secret').read().strip()

def post(body_bytes, sig=None):
    headers = {'Content-Type': 'application/json'}
    if sig:
        headers['X-Devio-Signature'] = sig
    req = urllib.request.Request(URL, data=body_bytes, method='POST', headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=45) as r:
            return r.status, r.read().decode()[:400]
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:400]

# 1. Unsigned → expect 401
body = json.dumps({'command': 'portfolio'}).encode()
print('1. unsigned:', post(body))

# 2. Bad signature → expect 401
bad = hmac.new(b'wrongsecret', body, hashlib.sha256).hexdigest()
print('2. bad sig :', post(body, bad))

# 3. Valid signature, portfolio command → expect 200 + prompt
good = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
print('3. valid   :', post(body, good))

# 4. Valid signature, unknown command → expect 400
body2 = json.dumps({'command': 'hack-me'}).encode()
sig2 = hmac.new(secret.encode(), body2, hashlib.sha256).hexdigest()
print('4. unknown :', post(body2, sig2))
