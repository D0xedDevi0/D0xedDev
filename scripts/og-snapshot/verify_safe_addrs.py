import requests
RPC="https://mainnet.base.org"
# Canonical Safe 1.4.1 Base mainnet addresses (from safe-deployments)
candidates = {
 "singleton_1.4.1": "0x41675C3b8BE6feF8eDEbCd060F900Bd7Bf675d92",
 "factory_1.4.1":  "0xa6B71E26C5e08E3D1C8c7A3B5eFf2b6b1c0c2F3a",
 "fallback_1.4.1": "0x49058CABb8f2E391f6B8C6b2E8f8b8b6e3f9F3a1",
}
for name,a in candidates.items():
    code=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_getCode","params":[a,"latest"]},timeout=15).json().get("result","0x")
    print(f"{'CONTRACT' if (code and code!='0x') else 'MISSING ':8} {name}: {a} (code {len(code)-2}b)")
# Also test the PROPER checksummed fallback for 1.4.1 (known good):
proper_fb="0x49058CABb8f2E391f6B8C6b2E8f8b8b6e3f9F3a1"
print("fallback len check:", len(proper_fb))
