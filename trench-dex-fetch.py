#!/usr/bin/env python3
"""Fetch DexScreener trending + new token profiles for trench radar."""
import json
import urllib.request

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())

print("=== TOKEN PROFILES (latest) ===")
try:
    data = fetch("https://api.dexscreener.com/token-profiles/latest/v1")
    for t in data[:15]:
        print(f"- {t.get('chainId','?')} | {t.get('description','')[:80]} | {t.get('url','')[:70]}")
except Exception as e:
    print("ERR", e)

print("\n=== BASE SEARCH ===")
try:
    data = fetch("https://api.dexscreener.com/latest/dex/search?q=base")
    pairs = data.get("pairs", [])
    bp = [p for p in pairs if p.get("chainId") == "base" and float(p.get("liquidity", {}).get("usd", 0) or 0) > 5000]
    bp.sort(key=lambda p: float(p.get("volume", {}).get("h24", 0) or 0), reverse=True)
    for p in bp[:12]:
        sym = p.get("baseToken", {}).get("symbol", "?")
        vol = float(p.get("volume", {}).get("h24", 0) or 0) / 1e6
        liq = float(p.get("liquidity", {}).get("usd", 0) or 0) / 1e3
        fdv = float(p.get("fdv", 0) or 0) / 1e6
        chg = p.get("priceChange", {}).get("h24", 0)
        print(f"- {sym:>10} vol24=${vol:.2f}M liq=${liq:.1f}K fdv=${fdv:.1f}M 24h={chg}%")
except Exception as e:
    print("ERR", e)

print("\n=== ROBINHOOD CHAIN SEARCH ===")
try:
    data = fetch("https://api.dexscreener.com/latest/dex/search?q=robinhood")
    pairs = data.get("pairs", [])
    rp = [p for p in pairs if p.get("chainId") == "robinhood" and float(p.get("liquidity", {}).get("usd", 0) or 0) > 5000]
    rp.sort(key=lambda p: float(p.get("volume", {}).get("h24", 0) or 0), reverse=True)
    for p in rp[:12]:
        sym = p.get("baseToken", {}).get("symbol", "?")
        vol = float(p.get("volume", {}).get("h24", 0) or 0) / 1e6
        liq = float(p.get("liquidity", {}).get("usd", 0) or 0) / 1e3
        fdv = float(p.get("fdv", 0) or 0) / 1e6
        chg = p.get("priceChange", {}).get("h24", 0)
        print(f"- {sym:>10} vol24=${vol:.2f}M liq=${liq:.1f}K fdv=${fdv:.1f}M 24h={chg}%")
except Exception as e:
    print("ERR", e)

print("\n=== SOLANA SEARCH ===")
try:
    data = fetch("https://api.dexscreener.com/latest/dex/search?q=solana")
    pairs = data.get("pairs", [])
    sp = [p for p in pairs if p.get("chainId") == "solana" and float(p.get("liquidity", {}).get("usd", 0) or 0) > 20000]
    sp.sort(key=lambda p: float(p.get("volume", {}).get("h24", 0) or 0), reverse=True)
    for p in sp[:12]:
        sym = p.get("baseToken", {}).get("symbol", "?")
        vol = float(p.get("volume", {}).get("h24", 0) or 0) / 1e6
        liq = float(p.get("liquidity", {}).get("usd", 0) or 0) / 1e3
        fdv = float(p.get("fdv", 0) or 0) / 1e6
        chg = p.get("priceChange", {}).get("h24", 0)
        print(f"- {sym:>10} vol24=${vol:.2f}M liq=${liq:.1f}K fdv=${fdv:.1f}M 24h={chg}%")
except Exception as e:
    print("ERR", e)
