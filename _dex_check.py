#!/usr/bin/env python3
import json, urllib.request, sys

# DexScreener latest token profiles
try:
    req = urllib.request.Request("https://api.dexscreener.com/token-profiles/latest/v1")
    with urllib.request.urlopen(req, timeout=10) as r:
        data = json.loads(r.read())
        print("=== DexScreener Latest Token Profiles (top 10) ===")
        for t in data[:10]:
            chain = t.get("chainId", "?")
            desc = t.get("description", "")[:80]
            url = t.get("url", "?")
            print(f"  {chain} | {url} | {desc}")
except Exception as e:
    print(f"DexScreener profiles error: {e}")

# Search Base
print("\n=== DexScreener: Base trending ===")
try:
    req = urllib.request.Request("https://api.dexscreener.com/latest/dex/search?q=base")
    with urllib.request.urlopen(req, timeout=10) as r:
        d = json.loads(r.read())
        pairs = d.get("pairs", [])
        sorted_pairs = sorted(pairs, key=lambda x: float(x.get("volume", {}).get("h24", 0) or 0), reverse=True)
        for p in sorted_pairs[:8]:
            sym = p.get("baseToken", {}).get("symbol", "?")
            qsym = p.get("quoteToken", {}).get("symbol", "?")
            vol = p.get("volume", {}).get("h24", "?")
            mcap = p.get("fdv", "?")
            price = p.get("priceUsd", "?")
            print(f"  {sym}/{qsym} | vol24h={vol} | fdv={mcap} | price=${price}")
except Exception as e:
    print(f"DexScreener base error: {e}")

# Search Solana
print("\n=== DexScreener: Solana trending ===")
try:
    req = urllib.request.Request("https://api.dexscreener.com/latest/dex/search?q=solana")
    with urllib.request.urlopen(req, timeout=10) as r:
        d = json.loads(r.read())
        pairs = d.get("pairs", [])
        sorted_pairs = sorted(pairs, key=lambda x: float(x.get("volume", {}).get("h24", 0) or 0), reverse=True)
        for p in sorted_pairs[:8]:
            sym = p.get("baseToken", {}).get("symbol", "?")
            qsym = p.get("quoteToken", {}).get("symbol", "?")
            vol = p.get("volume", {}).get("h24", "?")
            mcap = p.get("fdv", "?")
            price = p.get("priceUsd", "?")
            print(f"  {sym}/{qsym} | vol24h={vol} | fdv={mcap} | price=${price}")
except Exception as e:
    print(f"DexScreener solana error: {e}")

# GeckoTerminal new pools on Base
print("\n=== GeckoTerminal: Base new pools ===")
try:
    req = urllib.request.Request("https://api.geckoterminal.com/api/v2/networks/base/new_pools", headers={"accept": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as r:
        d = json.loads(r.read())
        pools = d.get("data", [])
        for p in pools[:5]:
            attrs = p.get("attributes", {})
            name = attrs.get("name", "?")
            vol = attrs.get("volume_usd", {}).get("h24", "?")
            print(f"  {name} | vol24h={vol}")
except Exception as e:
    print(f"GeckoTerminal base error: {e}")

# GeckoTerminal new pools on Solana
print("\n=== GeckoTerminal: Solana new pools ===")
try:
    req = urllib.request.Request("https://api.geckoterminal.com/api/v2/networks/solana/new_pools", headers={"accept": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as r:
        d = json.loads(r.read())
        pools = d.get("data", [])
        for p in pools[:5]:
            attrs = p.get("attributes", {})
            name = attrs.get("name", "?")
            vol = attrs.get("volume_usd", {}).get("h24", "?")
            print(f"  {name} | vol24h={vol}")
except Exception as e:
    print(f"GeckoTerminal solana error: {e}")

# BTC price check
print("\n=== BTC Price ===")
try:
    req = urllib.request.Request("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true")
    with urllib.request.urlopen(req, timeout=10) as r:
        d = json.loads(r.read())
        print(f"  BTC: ${d.get('bitcoin',{}).get('usd','?')} | 24h change: {d.get('bitcoin',{}).get('usd_24h_change','?')}%")
except Exception as e:
    print(f"Price check error: {e}")