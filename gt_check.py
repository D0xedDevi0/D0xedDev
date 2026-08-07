#!/usr/bin/env python3
import json, urllib.request

def fetch(url):
    req = urllib.request.Request(url, headers={'accept': 'application/json', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

# GeckoTerminal new pools on watched chains
for net in ["base", "solana", "robinhood", "monad"]:
    try:
        d = fetch(f"https://api.geckoterminal.com/api/v2/networks/{net}/new_pools")
        pools = d.get('data', [])[:5]
        print(f"=== {net} new pools ===")
        for p in pools:
            attrs = p.get('attributes', {})
            base = (attrs.get('base_token') or {}).get('symbol')
            quote = (attrs.get('quote_token') or {}).get('symbol')
            print(f"  {base}/{quote} vol24={attrs.get('volume_usd',{}).get('h24')} age={attrs.get('created_at','')[:16]}")
    except Exception as e:
        print(f"=== {net}: ERR {e} ===")
