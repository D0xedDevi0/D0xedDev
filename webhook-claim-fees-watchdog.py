#!/usr/bin/env python3
"""DEVIO fee-claim watchdog — auto-claims fees when they exceed threshold.

Uses the deterministic self-custody path (build-claim → sign with
agent-wallet.key → broadcast), since the Bankr agent wallet (0xf8f9) is NOT
the fee beneficiary (0x2312 is, and we hold that key).

Silent when nothing to do (watchdog pattern for cron no_agent=True).
"""
import json, subprocess, sys, urllib.request

KEY = open('/opt/data/.bankr-api-key').read().strip()
TOKEN = '0x3d447A385b068B38b2eaF4690B2131e34Ff2eba3'
MIN_USD = 0.10  # only claim when unclaimed fees ≥ $0.10

def get_fees():
    req = urllib.request.Request(f'https://api.bankr.bot/token-launches/{TOKEN}', headers={'X-API-Key': KEY})
    with urllib.request.urlopen(req, timeout=20) as r:
        d = json.loads(r.read())
    uf = d.get('launch', {}).get('unclaimedFees', {})
    return float(uf.get('usdValue', 0) or 0), uf

force = '--force' in sys.argv
usd, uf = get_fees()
print(f'unclaimed fees: ${usd:.4f} ({uf.get("tokenAmount", "?")} {uf.get("tokenSymbol", "")} + {uf.get("wethAmount", "?")} WETH)')

if not force and usd < MIN_USD:
    print(f'below ${MIN_USD} threshold — nothing to claim, staying silent')
    sys.exit(0)

r = subprocess.run(
    ['node', '/opt/data/D0XEDDEV/claim-devio-fees-selfcustody.js'],
    capture_output=True, text=True, timeout=240,
)
print(r.stdout)
if r.returncode != 0:
    print('CLAIM FAILED:', r.stderr[-500:])
    sys.exit(1)
