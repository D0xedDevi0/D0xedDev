import requests
RPC="https://mainnet.base.org"
for a in ["0xc60CeB40e4CfD32E6F22C639f9Da055d97Bc26f1","0x23129c0472172D75bEd1e6dd061301796760Ecd9","0x339559a2d1cd15059365fc7bd36b3047bba480e0"]:
    code=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_getCode","params":[a,"latest"]},timeout=15).json().get("result","0x")
    print(("EOA " if (not code or code=="0x") else "CONTRACT ")+a)
