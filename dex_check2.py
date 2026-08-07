import sys, json, urllib.request

def check_token(query, label):
    try:
        url = "https://api.dexscreener.com/latest/dex/search?q=" + query.replace(" ", "+")
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        resp = urllib.request.urlopen(req, timeout=10)
        d = json.loads(resp.read())
        pairs = d.get('pairs', [])
        print(f"=== {label} ===")
        for p in pairs[:8]:
            print(f"  {p['baseToken']['symbol']:>10} | ${float(p.get('priceUsd',0)):>12.8f} | vol24h: ${float(p.get('volume',{}).get('h24',0) or 0):>12,.0f} | fdv: ${float(p.get('fdv',0) or 0):>12,.0f} | {p.get('chainId','')}")
    except Exception as e:
        print(f"Error for {label}: {e}")

check_token("SPAIN", "SPAIN")
check_token("W26", "W26")
check_token("messi", "MESSI")
check_token("world cup", "WORLD CUP")
check_token("COBIE", "COBIE")
