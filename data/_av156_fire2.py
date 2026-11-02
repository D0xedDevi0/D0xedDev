#!/usr/bin/env python3
"""run#156 fire #2: loop frame. dedupe-check, post via xurl-real, read back."""
import json, re, subprocess, sys

ENV = {"HOME": "/opt/data", "PATH": "/usr/bin:/bin:/opt/data/bin"}
TEXT = ("\U0001F7E6 the 7702 gold desk isn't flipping once. it loops.\n"
        "\U0001F7E6 6 XAU/USD round-trips today, 18x, ~720K a clip: 4.34M cycled, +9,784 gross, 766s of exposure.\n"
        "\U0001F7E6 re-armed again 16:04 UTC, trade #7: 717,867 short at 3,956.96.\n"
        "@verantaxyz @base \U0001F7E6")
print("utf16 =", len(TEXT.encode("utf-16-le")) // 2)
if len(TEXT.encode("utf-16-le")) // 2 > 270:
    print("TOO LONG"); sys.exit(2)

# dedupe guard: own recent posts via search (NOT timeline), normalised
p = subprocess.run(["xurl", "search", "from:D0xedDevi0", "-n", "20"], capture_output=True, text=True, env=ENV, timeout=180)
d = json.loads(p.stdout)
rows = sorted(d.get("data") or [], key=lambda x: x["id"], reverse=True)
def normu(t):
    t = re.sub(r"https?://\S+", "", t)
    t = re.sub(r"\b[a-z0-9-]+\.(com|xyz|io|org|net|gg|ai|fi|app|dev|box)\b\S*", "", t)
    return " ".join(t.split())
nt = normu(TEXT)
opener = nt[:40].lower()
dup = False
for r in rows:
    rt = normu(r["text"])
    if rt == nt:
        dup = True
    if rt[:40].lower() == opener:
        dup = True
    print("  own:", r["id"], r["created_at"], "|", rt[:95])
print("DEDUPE:", "DUPLICATE - ABORT" if dup else "clean")
if dup:
    sys.exit(4)

p = subprocess.run(["xurl-real", "post", TEXT], capture_output=True, text=True, env=ENV, timeout=200)
print("EXIT", p.returncode)
print("OUT", p.stdout[:1500])
print("ERR", p.stderr[:800])
