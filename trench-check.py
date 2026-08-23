#!/usr/bin/env python3
import json, urllib.request

def get(url):
    req = urllib.request.Request(url, headers={'accept':'application/json','user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

# 1. CATE check on Solana
try:
    d = get("https://api.dexscreener.com/latest/dex/search?q=CATE")
    pairs = d.get('pairs') or []
    seen = set()
    for p in pairs:
        sym = p.get('baseToken',{}).get('symbol')
        chain = p.get('chainId')
        key = (chain, sym)
        if key in seen: continue
        seen.add(key)
        mcap = (p.get('marketCap') or 0)/1e6
        vol = (p.get('volume',{}).get('h24') or 0)/1e6
        print(f"CATE|{chain}|{sym}|mcap={mcap:.1f}M|vol24={vol:.1f}M|px={p.get('priceUsd')}|24h={p.get('priceChange',{}).get('h24')}")
except Exception as e:
    print("CATE err", e)

print("---BOOSTS---")
try:
    d = get("https://api.dexscreener.com/token-boosts/latest/v1")
    for p in d[:12]:
        print(p.get('chainId'), '|', (p.get('description') or '')[:70])
except Exception as e:
    print("boost err", e)

print("---PROFILES---")
try:
    d = get("https://api.dexscreener.com/token-profiles/latest/v1")
    for p in d[:10]:
        print(p.get('chainId'), '|', (p.get('description') or '')[:70])
except Exception as e:
    print("prof err", e)
