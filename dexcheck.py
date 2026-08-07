import json, urllib.request

def fetch(q):
    url = "https://api.dexscreener.com/latest/dex/search?q=" + q
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

for label, q, n in [("CASHCAT", "CASHCAT", 5), ("ANSEM", "ANSEM", 3), ("PUMP", "PUMP", 3), ("VIRTUAL", "VIRTUAL", 3), ("WOLF", "WOLF", 3)]:
    print("===", label, "===")
    try:
        d = fetch(q)
        for p in d.get("pairs", [])[:n]:
            bt = p.get("baseToken", {})
            print(p.get("chainId"), bt.get("symbol"),
                  "mcap=", p.get("marketCap"),
                  "fdv=", p.get("fdv"),
                  "vol24=", p.get("volume", {}).get("h24"),
                  "px=", p.get("priceUsd"),
                  "chg24=", p.get("priceChange", {}).get("h24"),
                  "liq=", p.get("liquidity", {}).get("usd"))
    except Exception as e:
        print("ERR", e)
