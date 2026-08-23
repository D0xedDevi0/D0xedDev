#!/usr/bin/env python3
import json, urllib.request

def get(url):
    req = urllib.request.Request(url, headers={'accept':'application/json','user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

for q in ["ANSEM", "PIPEDOG", "HYPE"]:
    try:
        d = get("https://api.dexscreener.com/latest/dex/search?q=" + q)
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
            liq = (p.get('liquidity',{}).get('usd') or 0)/1e3
            print(f"{q}|{chain}|{sym}|mcap={mcap:.1f}M|vol24={vol:.1f}M|liq={liq:.0f}K|24h={p.get('priceChange',{}).get('h24')}")
            if len(seen) >= 6: break
    except Exception as e:
        print(q, "err", e)
