import requests
RPC="https://mainnet.base.org"
A="0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e"
def call(data):
    r=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":A,"data":data},"latest"]},timeout=15).json()
    return r.get("result")
# VERSION() => 0x54fd4d50 ; decode as string
v=call("0x54fd4d50")
print("VERSION raw:", v)
if v and v!="0x":
    # strip 32-byte offset (first 32 bytes) then length then string
    import binascii
    body=v[2:]
    # common: 0x + offset(64) + len(64) + string
    ln=int(body[64:128],16) if len(body)>=128 else 0
    s=bytes.fromhex(body[128:128+ln*2]).decode('utf-8',errors='replace') if ln>0 else ""
    print("VERSION:", repr(s))
# getOwners() => 0xa0e67e2b
o=call("0xa0e67e2b")
print("getOwners():", o)
# isValidSignature magic value 0x1626ba7e with empty => already reverted, try legit probe
print("EIP-1271 revert => does NOT implement isValidSignature (or rejects dummy)")
# Is it a proxy? check masterCopy storage slot 0x360894a13ba1a3210667c828492db98dca3e2070ad078f2b4d1b6d2a2c7d8aff (ERC-1967)
slot="0x360894a13ba1a3210667c828492db98dca3e2070ad078f2b4d1b6d2a2c7d8aff"
mc=call("0x"+"0"*8)  # placeholder
r2=requests.post(RPC,json={"jsonrpc":"2.0","id":1,"method":"eth_getStorageAt","params":[A,slot,"latest"]},timeout=15).json()
print("ERC-1967 impl slot:", r2.get("result"))
