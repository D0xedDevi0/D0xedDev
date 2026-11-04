#!/usr/bin/env python3
"""run#156 fire: re-check whale book, post via xurl-real, read back."""
import json, subprocess, time, sys

W = "0xa0EFAf3bd26934bDa4cb36430632E7266111D9dc"
TEXT = ("\U0001F7E6 the 7702 gold desk stopped taking single flips. it loops now.\n"
        "\U0001F7E6 5 XAU/USD round-trips today, all 18x, 723K a clip: 3.62M cycled, +10,082 gross, ~10 min of exposure.\n"
        "\U0001F7E6 re-armed 16:01 UTC: 720,758 short at 3,956.77.\n"
        "@verantaxyz @base \U0001F7E6")
ENV = {"HOME": "/opt/data", "PATH": "/usr/bin:/bin:/opt/data/bin"}


def jget(url):
    for _ in range(3):
        p = subprocess.run(["curl", "-s", "--max-time", "25", "-A", "Mozilla/5.0", url],
                           capture_output=True, text=True)
        try:
            return json.loads(p.stdout)
        except Exception:
            continue
    return None


print("draft utf16 =", len(TEXT.encode("utf-16-le")) // 2)
b = jget(f"https://core.avantisfi.com/user-data?trader={W}")
pos = (b or {}).get("positions") or []
print("BOOK n=", len(pos))
for p in pos:
    print("  ", p.get("buy"), p.get("collateral"), p.get("leverage"), p.get("openPrice"), p.get("openedAt"))
if not pos:
    print("NOT LIVE ANYMORE -> abort, will reframe")
    sys.exit(3)

p = subprocess.run(["xurl-real", "post", TEXT], capture_output=True, text=True, env=ENV, timeout=180)
print("EXIT", p.returncode)
print("STDOUT", p.stdout[:1200])
print("STDERR", p.stderr[:600])
