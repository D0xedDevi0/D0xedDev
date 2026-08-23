#!/usr/bin/env python3
import json, urllib.request

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())

# HYPE BANK from token-profiles listing
print("=== HYPE BANK (profile pair) ===")
try:
    d = get("https://api.dexscreener.com/latest/dex/pairs/solana/422pnt8hnjkr7eghtuqud5gpu26a2s4mrzw5sgntpump")
    for p in (d.get("pairs") or [])[:2]:
        print(f"  {p.get('chainId')} | ${p.get('priceUsd')} | mcap ${p.get('marketCap',0):,.0f} | liq ${(p.get('liquidity') or {}).get('usd',0):,.0f} | v24 ${(p.get('volume') or {}).get('h24',0):,.0f} | age_s {(p.get('pairCreatedAt') or 0)}")
except Exception as e:
    print("  ERR", e)

# ANSEM via search
print("=== ANSEM ===")
try:
    d = get("https://api.dexscreener.com/latest/dex/search?q=ANSEM")
    n = 0
    for p in (d.get("pairs") or []):
        b = (p.get("pair") or {}).get("baseToken") or {}
        if b.get("symbol") == "ANSEM" and p.get("chainId") == "solana":
            print(f"  {p.get('chainId')} | ${p.get('priceUsd')} | mcap ${p.get('marketCap',0):,.0f} | v24 ${(p.get('volume') or {}).get('h24',0):,.0f} | liq ${(p.get('liquidity') or {}).get('usd',0):,.0f}")
            n += 1
        if n >= 2:
            break
    if n == 0:
        print("  none found")
except Exception as e:
    print("  ERR", e)

# CASHCAT spot
print("=== CASHCAT ===")
try:
    d = get("https://api.dexscreener.com/latest/dex/search?q=CASHCAT")
    n = 0
    for p in (d.get("pairs") or []):
        b = (p.get("pair") or {}).get("baseToken") or {}
        if b.get("symbol") == "CASHCAT" and p.get("chainId") == "robinhood":
            print(f"  {p.get('chainId')} | ${p.get('priceUsd')} | mcap ${p.get('marketCap',0):,.0f} | v24 ${(p.get('volume') or {}).get('h24',0):,.0f} | chg24 {(p.get('priceChange') or {}).get('h24')}%")
            n += 1
        if n >= 1:
            break
    if n == 0:
        print("  none found")
except Exception as e:
    print("  ERR", e)
