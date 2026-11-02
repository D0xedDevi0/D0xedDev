#!/usr/bin/env python3
"""run#154 whale probe: 0xa0EFAf3b GOLD DESK — confirm book, pull history/PnL."""
import json, subprocess, datetime, sys

WHALE = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
TX = "0x5c099e0e47eba4801902"

def get(url, tries=4):
    for _ in range(tries):
        p = subprocess.run(["curl", "-s", "--max-time", "30", "-A", "Mozilla/5.0", url],
                           capture_output=True, text=True)
        try:
            return json.loads(p.stdout)
        except Exception:
            continue
    return None

print("=== WHALE PROBE", datetime.datetime.now(datetime.UTC).strftime("%H:%M UTC"), "===")
for name, url in [
    ("user-data", f"https://core.avantisfi.com/user-data?trader={WHALE}"),
    ("positions", f"https://core.avantisfi.com/positions?trader={WHALE}"),
    ("open-orders", f"https://core.avantisfi.com/open-orders?trader={WHALE}"),
    ("hist-closed", f"https://api.avantisfi.com/v2/history?trader={WHALE}&limit=20"),
    ("hist-trades", f"https://api.avantisfi.com/v2/trades?trader={WHALE}&limit=20"),
    ("hist-toptrades", f"https://api.avantisfi.com/v2/top-trades?trader={WHALE}&limit=20"),
]:
    d = get(url)
    if d is None:
        print(f"-- {name}: READ FAIL {url}")
        continue
    if isinstance(d, list):
        print(f"-- {name}: list len={len(d)}")
    elif isinstance(d, dict):
        print(f"-- {name}: keys={list(d.keys())[:12]}")
    s = json.dumps(d)
    print("   ", s[:600])
