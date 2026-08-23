#!/usr/bin/env python3
"""Fetch specific tickers + new pools for trench radar."""
import json
import urllib.request

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())

tickers = ["CASHCAT", "ANSEM", "CATE", "PUMP", "VIRTUAL", "PIPEDOG", "WOLF", "POOLS", "FRONG"]
for t in tickers:
    print(f"=== {t} ===")
    try:
        data = fetch(f"https://api.dexscreener.com/latest/dex/search?q={t}")
        pairs = data.get("pairs", [])
        seen = set()
        for p in pairs[:8]:
            chain = p.get("chainId", "?")
            sym = p.get("baseToken", {}).get("symbol", "?")
            key = (chain, sym)
            if key in seen:
                continue
            seen.add(key)
            vol = float(p.get("volume", {}).get("h24", 0) or 0) / 1e6
            liq = float(p.get("liquidity", {}).get("usd", 0) or 0) / 1e3
            fdv = float(p.get("fdv", 0) or 0) / 1e6
            mcap = float(p.get("marketCap", 0) or 0) / 1e6
            chg = p.get("priceChange", {}).get("h24", 0)
            age = p.get("pairCreatedAt", 0)
            print(f"- {chain:>10}/{sym:>10} vol24=${vol:.2f}M liq=${liq:.1f}K fdv=${fdv:.1f}M mcap=${mcap:.1f}M 24h={chg}%")
    except Exception as e:
        print("ERR", e)

print("\n=== GECKOTERMINAL NEW POOLS ===")
for net in ["base", "solana", "robinhood"]:
    print(f"-- {net} --")
    try:
        data = fetch(f"https://api.geckoterminal.com/api/v2/networks/{net}/new_pools")
        for pool in data.get("data", [])[:6]:
            attrs = pool.get("attributes", {})
            name = attrs.get("name", "?")
            vol = float(attrs.get("volume_usd", {}).get("h24", 0) or 0)
            print(f"- {name} vol24=${vol:.0f}")
    except Exception as e:
        print("ERR", e)
