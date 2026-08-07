#!/usr/bin/env python3
import json, sys, urllib.request

def get(url):
    req = urllib.request.Request(url, headers={'accept': 'application/json', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())

def fmt_pair(p):
    bt = (p.get('baseToken') or {}).get('symbol', '?')
    chg = (p.get('priceChange') or {}).get('h24')
    vol = (p.get('volume') or {}).get('h24')
    return f"{p.get('chainId','?'):>12} {bt:<12} FDV={p.get('fdv','?')} vol24={vol} chg24={chg}"

for q in sys.argv[1:]:
    print(f"=== {q} ===")
    try:
        d = get(f"https://api.dexscreener.com/latest/dex/search?q={q}")
        pairs = d.get('pairs') or []
        for p in pairs[:8]:
            print(fmt_pair(p))
        if not pairs:
            print("(no pairs)")
    except Exception as e:
        print(f"ERROR: {e}")
