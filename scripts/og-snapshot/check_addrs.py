import requests
RPC="https://mainnet.base.org"
addr_map={
 "Cody trust anchor (SOUL/USER.md, ADMIN_WALLET)": "0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e",
 "Old DEVIO admin (DEVIO-v2.md §5)": "0x23129c0472172D75bEd1e6dd061301796760Ecd9",
 "x402 PAYTO (mint-d0xeddev-x402.mjs)": "0x339559a2d1cd15059365fc7bd36b3047bba480e0",
 "Helixa contract (scripts HELIXA)": "0x2e3B541C59D38b84E3Bc54e977200230A204Fe60",
}
for label,a in addr_map.items():
    code=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_getCode","params":[a,"latest"]},timeout=15).json().get("result","0x")
    kind="CONTRACT" if code and code!="0x" else "EOA"
    print(f"{kind:8} | {label}\n        {a}")
