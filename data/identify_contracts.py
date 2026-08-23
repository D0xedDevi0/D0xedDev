#!/usr/bin/env python3
# Identify top contract addresses - check for source code / labels
import subprocess, json, sys
targets = {
 "0x74b2cb121fc5b057dd66b582dfc263153263104b": "top trader 66 events",
 "0x6aeea90d8e4bd8148188d649f313eb2d897d5667": "43 events",
 "0x0915deb3ad5b7ca1c7e8b4d4074463a82eac3421": "30 events",
 "0x2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb": "15 events (tx-builder exec contract?)",
}
for addr, note in targets.items():
    # try etherscan-source to see if verified contract
    try:
        out = subprocess.run(["cast","etherscan-source",addr,"--chain","base"],
                             capture_output=True, text=True, timeout=90)
        src = out.stdout
        # find contract name
        import re
        names = re.findall(r'contract\s+(\w+)', src)[:5]
        print(f"\n{addr}  [{note}]")
        print("  contract names:", names if names else "unverified/no source")
        print("  src len:", len(src))
    except Exception as e:
        print(f"{addr} ERR {e}")
