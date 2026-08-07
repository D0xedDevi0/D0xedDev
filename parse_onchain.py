import json, sys

def load(p):
    try:
        with open(p) as f:
            return json.load(f)
    except Exception as e:
        print(f"ERR {p}: {e}")
        return None

# GeckoTerminal new pools on base
d = load("/tmp/base_pools.json")
if d and "data" in d:
    pools = d["data"]
    print(f"=== BASE NEW POOLS ({len(pools)}) ===")
    for p in pools[:10]:
        attrs = p.get("attributes", {})
        name = attrs.get("name", "?")
        age = attrs.get("age", "?")
        vol = attrs.get("volume_usd", {}).get("h24", "?")
        print(f"- {name} | age={age} | vol24={vol}")

# DexScreener token profiles (trending-ish)
d = load("/tmp/profiles.json")
if isinstance(d, list):
    print(f"\n=== DEXSCREENER TOKEN PROFILES ({len(d)}) ===")
    for x in d[:10]:
        print(f"- {x.get('chainId')} | {x.get('url')}")

# Search results
for name, path in [("ROBINHOOD", "/tmp/rh.json"), ("CASHCAT", "/tmp/cashcat.json"), ("ANSEM", "/tmp/ansem.json")]:
    d = load(path)
    print(f"\n=== {name} ===")
    if d and "pairs" in d:
        for p in (d.get("pairs") or [])[:6]:
            bt = p.get("baseToken", {})
            q = p.get("quoteToken", {})
            print(f"- {bt.get('symbol')}/{q.get('symbol')} on {p.get('chainId')} | mcap={p.get('marketCap')} | liq={p.get('liquidity',{}).get('usd')} | vol24={p.get('volume',{}).get('h24')} | age={p.get('creationTime')}")
    else:
        print("no pairs or err")
