#!/usr/bin/env python3
import json, subprocess

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"

def fetch(url, outfile):
    subprocess.run(["curl", "-s", "-A", UA, url, "-o", outfile], check=True, timeout=20)

def load(f):
    with open(f) as fp:
        return json.load(fp)

# ANSEM on solana
try:
    fetch("https://api.dexscreener.com/latest/dex/search?q=ANSEM", "/tmp/ds_ansem.json")
    d = load("/tmp/ds_ansem.json")
    pairs = d.get("pairs", [])
    print("=== ANSEM ===")
    for p in pairs[:3]:
        print(f"  {p.get('baseToken',{}).get('symbol')} | vol24h={p.get('volume',{}).get('h24')} | fdv={p.get('fdv')} | mcap={p.get('marketCap')} | px={p.get('priceUsd')} | chain={p.get('chainId')}")
except Exception as e:
    print(f"ANSEM error: {e}")

# CASHCAT on robinhood
try:
    fetch("https://api.dexscreener.com/latest/dex/search?q=CASHCAT", "/tmp/ds_cashcat.json")
    d = load("/tmp/ds_cashcat.json")
    pairs = d.get("pairs", [])
    print("\n=== CASHCAT ===")
    for p in pairs[:3]:
        print(f"  {p.get('baseToken',{}).get('symbol')} | vol24h={p.get('volume',{}).get('h24')} | fdv={p.get('fdv')} | mcap={p.get('marketCap')} | px={p.get('priceUsd')} | chain={p.get('chainId')}")
except Exception as e:
    print(f"CASHCAT error: {e}")

# CATE on solana
try:
    fetch("https://api.dexscreener.com/latest/dex/search?q=CATE", "/tmp/ds_cate.json")
    d = load("/tmp/ds_cate.json")
    pairs = d.get("pairs", [])
    print("\n=== CATE (top by vol) ===")
    for p in sorted(pairs, key=lambda x: float(x.get('volume',{}).get('h24',0) or 0), reverse=True)[:4]:
        print(f"  {p.get('baseToken',{}).get('symbol')} | vol24h={p.get('volume',{}).get('h24')} | fdv={p.get('fdv')} | mcap={p.get('marketCap')} | px={p.get('priceUsd')} | chain={p.get('chainId')}")
except Exception as e:
    print(f"CATE error: {e}")

# PUMP
try:
    fetch("https://api.dexscreener.com/latest/dex/search?q=PUMP", "/tmp/ds_pump.json")
    d = load("/tmp/ds_pump.json")
    pairs = d.get("pairs", [])
    print("\n=== PUMP (top by vol) ===")
    for p in sorted(pairs, key=lambda x: float(x.get('volume',{}).get('h24',0) or 0), reverse=True)[:3]:
        print(f"  {p.get('baseToken',{}).get('symbol')} | vol24h={p.get('volume',{}).get('h24')} | fdv={p.get('fdv')} | mcap={p.get('marketCap')} | px={p.get('priceUsd')} | chain={p.get('chainId')}")
except Exception as e:
    print(f"PUMP error: {e}")
