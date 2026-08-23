#!/usr/bin/env python3
"""Layer 2 — DexScreener spot checks for evening run."""
import json, urllib.request, sys

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())

def fmt_pair(p):
    a = p.get("pair", {})
    base = (a.get("baseToken") or {}).get("symbol", "?")
    chain = p.get("chainId", "?")
    price = p.get("priceUsd", "?")
    mcap = p.get("marketCap", 0)
    liq = (p.get("liquidity") or {}).get("usd", 0)
    v24 = (p.get("volume") or {}).get("h24", 0)
    age = p.get("pairCreatedAt", 0)
    return f"{base} | {chain} | ${price} | mcap ${mcap:,.0f} | liq ${liq:,.0f} | v24 ${v24:,.0f}"

# 1. HYPE BANK token search
print("=== HYPE BANK ===")
try:
    d = get("https://api.dexscreener.com/latest/dex/search?q=HYPE%20BANK")
    for p in (d.get("pairs") or [])[:4]:
        print(fmt_pair(p), "|", p.get("url", ""))
except Exception as e:
    print("ERR", e)

# 2. PUNO search
print("\n=== PUNO ===")
try:
    d = get("https://api.dexscreener.com/latest/dex/search?q=PUNO")
    for p in (d.get("pairs") or [])[:4]:
        print(fmt_pair(p), "|", p.get("url", ""))
except Exception as e:
    print("ERR", e)

# 3. HYPE spot
print("\n=== HYPE ===")
try:
    d = get("https://api.dexscreener.com/latest/dex/search?q=HYPE")
    seen = set()
    for p in (d.get("pairs") or []):
        b = (p.get("pair") or {}).get("baseToken") or {}
        if b.get("symbol") == "HYPE" and b.get("address") not in seen and p.get("chainId") in ("hyperliquid", "base", "solana", "ethereum"):
            seen.add(b.get("address"))
            print(fmt_pair(p), "|", p.get("url", ""))
        if len(seen) >= 4:
            break
except Exception as e:
    print("ERR", e)

# 4. Trending on watched chains
print("\n=== TRENDING (token-profiles) ===")
try:
    d = get("https://api.dexscreener.com/token-profiles/trending/v1")
    for p in d[:10]:
        print(p.get("chain"), "|", (p.get("description") or "")[:90], "|", p.get("url", ""))
except Exception as e:
    print("ERR", e)
