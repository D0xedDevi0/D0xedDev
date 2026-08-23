#!/usr/bin/env python3
# Check if any top trader addresses are known smart-contract wallets (agent candidates)
# A contract has code at its address; EOA has none.
import subprocess, sys
rpc = "https://mainnet.base.org"
users = [
 "0x74b2cb121fc5b057dd66b582dfc263153263104b",
 "0x6aeea90d8e4bd8148188d649f313eb2d897d5667",
 "0x0915deb3ad5b7ca1c7e8b4d4074463a82eac3421",
 "0x2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb",
 "0x7f0fbb54d3961a59040d3fcba3b6e9959f0e3fff",
 "0xecd54cf495386117a8f4a5cc4bbe8cf924d841f6",
 "0x93ab038d544c10f437227bdd33c19faf75e592c2",
 "0x8e1c4e0a7e85b2490f6d811824515d6fad3115a6",
]
for u in users:
    try:
        out = subprocess.run(["cast","code",u,"-r",rpc], capture_output=True, text=True, timeout=60)
        code = out.stdout.strip()
        is_contract = code not in ("", "0x") and not code.startswith("Error")
        print(f"{u}  contract={is_contract}")
    except Exception as e:
        print(f"{u}  ERR {e}")
