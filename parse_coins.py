import json

def load(p):
    try:
        with open(p) as f:
            return json.load(f)
    except Exception as e:
        print(f"ERR {p}: {e}")
        return None

for name, path in [("CATE", "/opt/data/D0XEDDEV/cate.json"), ("PUMP", "/opt/data/D0XEDDEV/pump.json"), ("VIRTUAL", "/opt/data/D0XEDDEV/virtual.json")]:
    d = load(path)
    print(f"\n=== {name} ===")
    if d and "pairs" in d:
        seen = set()
        for p in (d.get("pairs") or [])[:12]:
            bt = p.get("baseToken", {})
            sym = bt.get("symbol")
            key = (p.get("chainId"), sym)
            if key in seen:
                continue
            seen.add(key)
            print(f"- {sym}/{p.get('quoteToken',{}).get('symbol')} on {p.get('chainId')} | mcap={p.get('marketCap')} | liq={p.get('liquidity',{}).get('usd')} | vol24={p.get('volume',{}).get('h24')} | price={p.get('priceUsd')} | 24h%={p.get('priceChange',{}).get('h24')}")
