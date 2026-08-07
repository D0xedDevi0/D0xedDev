import json, urllib.request

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

# VIRTUAL on base: search for the known pair address from scanner (0x3f0296BF652e19bca772EC3dF08b32732F93014A is token; use pair search)
d = fetch("https://api.dexscreener.com/latest/dex/search?q=0x3f0296BF652e19bca772EC3dF08b32732F93014A")
for p in d.get("pairs", [])[:5]:
    bt = p.get("baseToken", {})
    print(p.get("chainId"), bt.get("symbol"),
          "mcap=", p.get("marketCap"),
          "fdv=", p.get("fdv"),
          "vol24=", p.get("volume", {}).get("h24"),
          "px=", p.get("priceUsd"),
          "chg24=", p.get("priceChange", {}).get("h24"),
          "liq=", p.get("liquidity", {}).get("usd"))

# Base trending
print("=== BASE TRENDING ===")
try:
    d2 = fetch("https://api.dexscreener.com/token-boosts/top/v1?chainId=base")
    for t in d2[:10]:
        print(t.get("tokenAddress"), t.get("chainId"), t.get("amount"))
except Exception as e:
    print("ERR", e)
