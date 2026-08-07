import sys, json, urllib.request

def check_chain(chain_name, label):
    try:
        url = "https://api.dexscreener.com/latest/dex/search?q=" + chain_name
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        resp = urllib.request.urlopen(req, timeout=10)
        d = json.loads(resp.read())
        pairs = d.get('pairs', [])
        chain_pairs = [p for p in pairs if p.get('chainId') == chain_name]
        chain_sorted = sorted(chain_pairs, key=lambda x: float(x.get('volume',{}).get('h24',0) or 0), reverse=True)
        print(f"\n=== {label} Top 10 by Volume ===")
        for p in chain_sorted[:10]:
            vol = float(p.get('volume',{}).get('h24',0) or 0)
            fdv = float(p.get('fdv',0) or 0)
            price = float(p.get('priceUsd',0) or 0)
            print(f"  {p['baseToken']['symbol']:>12} | ${price:>12.8f} | vol24h: ${vol:>12,.0f} | fdv: ${fdv:>12,.0f}")
    except Exception as e:
        print(f"Error for {label}: {e}")

check_chain("robinhood", "Robinhood Chain")
check_chain("solana", "Solana")
check_chain("base", "Base")
