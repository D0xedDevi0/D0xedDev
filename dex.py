#!/usr/bin/env python3
import json, sys, urllib.request

def get(q):
    url = "https://api.dexscreener.com/latest/dex/search?q=" + q
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

for q in sys.argv[1:]:
    print("===", q, "===")
    try:
        d = get(q)
        seen = set()
        for p in d.get("pairs", [])[:8]:
            bt = p.get("baseToken", {})
            key = (bt.get("symbol"), p.get("chainId"))
            if key in seen:
                continue
            seen.add(key)
            print(f"{bt.get('symbol')} {bt.get('name')} | {p.get('chainId')} | mcap={p.get('marketCap')} | vol24={p.get('volume',{}).get('h24')} | 24h%={p.get('priceChange',{}).get('h24')} | liq={p.get('liquidity',{}).get('usd')}")
    except Exception as e:
        print("ERR", e)
