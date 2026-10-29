#!/usr/bin/env python3
"""run#109 fire: post the third gold-desk session with a 5-try loop + ghost check."""
import json, subprocess, time, re, sys, os

TEXT = """🟦 the 7702 gold desk sat out 2h44m, then ran a third session — first green.
🟦 three legs in 26 min, pair 21 XAU, long every one, 15x held.
🟦 tell: each re-open was the whole stack — 783K, 780K, 777K.
🟦 last leg paid 792,011. net plus 6.6K.
@verantaxyz @base 🟦😎"""

XCLI = "/opt/data/bin/xcli"
XURL = "/opt/data/bin/xurl"
ENV = dict(os.environ, HOME="/opt/data")
NORM = lambda s: re.sub(r"\s+", " ", re.sub(r"https?://\S+", "", s or "")).strip().lower()


def own_recent(n=12):
    p = subprocess.run([XCLI, "search", "from:D0xedDevi0", "-n", str(n)],
                       capture_output=True, text=True, timeout=180)
    try:
        d = json.loads(p.stdout)
    except Exception:
        return None
    return d if isinstance(d, list) else (d.get("data") or None)


def ghost():
    s = own_recent()
    if not s:
        return None
    key = NORM(TEXT)[:60]
    for t in s:
        if NORM(t.get("text") or "").startswith(key[:40]):
            return t.get("id")
    return None


print("UTF16", len(TEXT.encode("utf-16-le")) // 2)
g = ghost()
if g:
    print("GHOST_ALREADY_LIVE", g)
    sys.exit(0)

for attempt in range(1, 6):
    p = subprocess.run([XURL, "post", TEXT], capture_output=True, text=True, env=ENV, timeout=180)
    out = (p.stdout or "").strip()
    print(f"--- attempt {attempt} rc={p.returncode}")
    print(out[:600])
    try:
        d = json.loads(out)
    except Exception:
        d = None
    rid = None
    if isinstance(d, dict):
        dd = d.get("data")
        if isinstance(dd, dict):
            rid = dd.get("id")
        if not rid:
            errs = d.get("errors") or (d.get("detail") and [{"message": d.get("detail"), "code": d.get("status")}])
            print("  parsed errors:", json.dumps(errs)[:300] if errs else "none")
    if rid:
        print("LANDED", rid)
        sys.exit(0)
    time.sleep(40)
    g = ghost()
    if g:
        print("GHOST_FOUND after failed report:", g)
        sys.exit(0)

print("ALL_ATTEMPTS_FAILED")
sys.exit(1)
