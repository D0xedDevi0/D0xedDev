#!/usr/bin/env python3
"""Quick DexScreener/GeckoTerminal query helper for trench-radar."""
import json, sys, urllib.request

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())

def show_pairs(q, limit=8):
    d = get(f"https://api.dexscreener.com/latest/dex/search?q={q}")
    print(f"=== {q} ===")
    for p in d.get("pairs", [])[:limit]:
        b = p.get("baseToken", {})
        print(f"{p.get('chainId')} {b.get('symbol')} | mcap {p.get('marketCap')} | vol24 {p.get('volume',{}).get('h24')} | 24h {p.get('priceChange',{}).get('h24')} | px {p.get('priceUsd')}")
    print()

if __name__ == "__main__":
    for q in sys.argv[1:]:
        show_pairs(q)
