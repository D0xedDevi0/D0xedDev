#!/usr/bin/env python3
"""run#158 fire: reversal/bleed frame. dedupe (own search), post via xurl-real, read back."""
import json, re, subprocess, sys

ENV = {"HOME": "/opt/data", "PATH": "/usr/bin:/bin:/opt/data/bin"}
TEXT = ("\U0001F7E6 gold rolled over and the 7702 desk kept buying it.\n"
        "\U0001F7E6 4 straight XAU/USD longs since 18:12 UTC, all red: -54.6K in 85 min.\n"
        "\U0001F7E6 the loop that made +9.8K this morning sits at -72.6K on the day, flat since 19:37.\n"
        "@verantaxyz @base \U0001F7E6")
n = len(TEXT.encode("utf-16-le")) // 2
print("utf16 =", n)
if n > 270:
    print("TOO LONG"); sys.exit(2)
for bad in ("$", "<", ">"):
    if bad in TEXT:
        print("FORBIDDEN CHAR", bad); sys.exit(3)


def normu(t):
    t = re.sub(r"https?://\S+", "", t)
    t = re.sub(r"\b[a-z0-9-]+\.(com|xyz|io|org|net|gg|ai|fi|app|dev|box)\b\S*", "", t)
    return " ".join(t.split())


p = subprocess.run(["xurl", "search", "from:D0xedDevi0", "-n", "20"], capture_output=True, text=True, env=ENV, timeout=200)
try:
    d = json.loads(p.stdout)
except Exception:
    print("SEARCH FAILED:", p.stdout[:300], p.stderr[:300]); sys.exit(5)
rows = sorted(d.get("data") or [], key=lambda x: x["id"], reverse=True)
nt = normu(TEXT)
opener = nt[:40].lower()
dup = False
for r in rows:
    rt = normu(r["text"])
    if rt == nt or rt[:40].lower() == opener:
        dup = True
    print("  own:", r["id"], r["created_at"], "|", rt[:95])
print("DEDUPE:", "DUPLICATE - ABORT" if dup else "clean")
if dup:
    sys.exit(4)

p = subprocess.run(["xurl-real", "post", TEXT], capture_output=True, text=True, env=ENV, timeout=240)
print("EXIT", p.returncode)
print("OUT", p.stdout[:1500])
print("ERR", p.stderr[:800])
