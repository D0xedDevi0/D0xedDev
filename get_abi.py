import json, urllib.request

# Etherscan V2 API
chainid = "8453"
addr = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
url = f"https://api.etherscan.io/v2/api?chainid={chainid}&module=contract&action=getabi&address={addr}"
try:
    with urllib.request.urlopen(url, timeout=30) as r:
        d = json.load(r)
    print("status", d.get("status"), d.get("message"))
    result = d.get("result")
    if result and "[-" in result:
        open("/opt/data/D0XEDDEV/abi.json","w").write(result)
        print("ABI saved, len", len(result))
except Exception as e:
    print("ERR", e)
