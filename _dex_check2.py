#!/usr/bin/env python3
import json, subprocess, sys

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"

def fetch(url, outfile):
    subprocess.run(["curl", "-s", "-A", UA, url, "-o", outfile], check=True, timeout=20)

def load(f):
    with open(f) as fp:
        return json.load(fp)

# 1. Token profiles
try:
    fetch("https://api.dexscreener.com/token-profiles/latest/v1", "/tmp/ds_profiles.json")
    data = load("/tmp/ds_profiles.json")
    print("=== DexScreener Latest Token Profiles (top 12) ===")
    for t in data[:12]:
        chain = t.get("chainId", "?")
        desc = t.get("description", "")[:70]
        url = t.get("url", "?")
        print(f"  {chain} | {url} | {desc}")
except Exception as e:
    print(f"profiles error: {e}")

# 2. Base trending search
try:
    fetch("https://api.dexscreener.com/latest/dex/search?q=base", "/tmp/ds_base.json")
    d = load("/tmp/ds_base.json")
    pairs = sorted(d.get("pairs", []), key=lambda x: float(x.get("volume", {}).get("h24", 0) or 0), reverse=True)
    print("\n=== DexScreener: 'base' search by 24h vol (top 10) ===")
    seen = set()
    for p in pairs:
        sym = p.get("baseToken", {}).get("symbol", "?")
        if sym in seen:
            continue
        seen.add(sym)
        vol = p.get("volume", {}).get("h24", "?")
        fdv = p.get("fdv", "?")
        mcap = p.get("marketCap", "?")
        price = p.get("priceUsd", "?")
        age = p.get("pairCreatedAt", 0)
        print(f"  {sym} | vol24h={vol} | fdv={fdv} | mcap={mcap} | price=${price}")
        if len(seen) >= 10:
            break
except Exception as e:
    print(f"base search error: {e}")

# 3. Solana trending search
try:
    fetch("https://api.dexscreener.com/latest/dex/search?q=solana", "/tmp/ds_sol.json")
    d = load("/tmp/ds_sol.json")
    pairs = sorted(d.get("pairs", []), key=lambda x: float(x.get("volume", {}).get("h24", 0) or 0), reverse=True)
    print("\n=== DexScreener: 'solana' search by 24h vol (top 10) ===")
    seen = set()
    for p in pairs:
        sym = p.get("baseToken", {}).get("symbol", "?")
        if sym in seen:
            continue
        seen.add(sym)
        vol = p.get("volume", {}).get("h24", "?")
        fdv = p.get("fdv", "?")
        mcap = p.get("marketCap", "?")
        price = p.get("priceUsd", "?")
        print(f"  {sym} | vol24h={vol} | fdv={fdv} | mcap={mcap} | price=${price}")
        if len(seen) >= 10:
            break
except Exception as e:
    print(f"solana search error: {e}")

# 4. Trending boards per chain (GeckoTerminal)
for network in ["base", "solana", "robinhood"]:
    try:
        url = f"https://api.geckoterminal.com/api/v2/networks/{network}/trending_pools"
        out = f"/tmp/gt_{network}.json"
        subprocess.run(["curl", "-s", "-A", UA, "-H", "accept: application/json", url, "-o", out], check=True, timeout=20)
        d = load(out)
        pools = d.get("data", [])
        print(f"\n=== GeckoTerminal trending pools: {network} (top 5) ===")
        for p in pools[:5]:
            attrs = p.get("attributes", {})
            name = attrs.get("name", "?")
            vol = attrs.get("volume_usd", {}).get("h24", "?")
            print(f"  {name} | vol24h={vol}")
    except Exception as e:
        print(f"geckoterminal {network} error: {e}")

# 5. GeckoTerminal new pools per watched chain
for network in ["base", "solana"]:
    try:
        url = f"https://api.geckoterminal.com/api/v2/networks/{network}/new_pools"
        out = f"/tmp/gt_new_{network}.json"
        subprocess.run(["curl", "-s", "-A", UA, "-H", "accept: application/json", url, "-o", out], check=True, timeout=20)
        d = load(out)
        pools = d.get("data", [])
        print(f"\n=== GeckoTerminal NEW pools: {network} (top 6) ===")
        for p in pools[:6]:
            attrs = p.get("attributes", {})
            name = attrs.get("name", "?")
            vol = attrs.get("volume_usd", {}).get("h24", "?")
            print(f"  {name} | vol24h={vol}")
    except Exception as e:
        print(f"geckoterminal new {network} error: {e}")
