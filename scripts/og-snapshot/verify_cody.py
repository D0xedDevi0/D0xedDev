import requests
RPC="https://mainnet.base.org"
A="0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e"
# 1. is it a contract?
code=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_getCode","params":[A,"latest"]},timeout=15).json().get("result","0x")
print("code len:", len(code)-2 if code else 0, "=> CONTRACT" if code and code!="0x" else "EOA")
# 2. does it implement EIP-1271 isValidSignature(bytes32,bytes) ?
# function selector isValidSignature(bytes32,bytes) = 0x1626ba7e
sel="0x1626ba7e"
# craft a dummy call: isValidSignature(0x00..00, 0x)
calldata=sel+"0"*64+"0"*64  # bytes32 hash=0, offset for bytes=32, length=0 -> simplified
# proper: bytes32(32-byte) + bytes(offset=0x20, len=0)
proper = sel + "0"*64 + "0000000000000000000000000000000000000000000000000000000000000020" + "0000000000000000000000000000000000000000000000000000000000000000"
r=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":A,"data":proper},"latest"]},timeout=15).json()
print("EIP-1271 call result:", r)
# 3. check if it looks like a Safe (has getOwners / domainSeparator / VERSION)
for fn in ["0x0a9b6e9b","0xry"]:
    pass
ver_sel="0x54fd4d50"  # VERSION()
rv=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":A,"data":ver_sel},"latest"]},timeout=15).json()
print("VERSION() raw:", rv)
