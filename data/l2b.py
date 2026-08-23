#!/usr/bin/env python3
"""GT trending per watched chain + ANSEM spot."""
import json, urllib.request

def get(url):
    req = urllib.request.Request(url, headers={"accept": "application/json", "User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())

for net in ["base", "solana", "robinhood"]:
    print(f"=== GT TRENDING {net} ===")
    try:
        d = get(f"https://api.geckoterminal.com/api/v2/networks/{net}/trending_pools?page=1")
        for p in (d.get("data") or [])[:5]:
            a = p["attributes"]
            print(f"  {a.get('name')} | liq ${float(a.get('reserve_in_usd') or 0):,.0f} | vol24 ${float(a.get('volume_usd',{}).get('h24') or 0):,.0f} | price_chg24 {a.get('price_change_percentage',{}).get('h24')}%")
    except Exception as e:
        print("  ERR", e)

print("=== ANSEM spot ===")
try:
    d = get("https://api.dexscreener.com/latest/dex/search?q=ANSEM")
    seen = set()
    for p in (d.get("pairs") or []):
        b = (p.get("pair") or {}).get("baseToken") or {}
        if b.get("symbol") == "ANSEM" and p.get("chainId") == "solana" and b.get("address") not in seen:
            seen.add(b.get("address"))
            print(f"  ANSEM sol | ${p.get('priceUsd')} | mcap ${p.get('marketCap',0):,.0f} | v24 ${(p.get('volume') or {}).get('h24',0):,.0f} | liq ${(p.get('liquidity') or {}).get('usd',0):,.0f}")
        if len(seen) >= 2:
            break
except Exception as e:
    print("  ERR", e)
