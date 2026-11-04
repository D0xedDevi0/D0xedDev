#!/usr/bin/env python3
"""Audit the mention listener's filter logic against known real cases."""
import importlib.util, sys, os
os.environ["HOME"] = "/opt/data"

# 1) the canonical spam verdict the listener now defers to
spec = importlib.util.spec_from_file_location("xm", "/opt/data/scripts/x-mentions-complete.py")
try:
    xm = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(xm)
    canon = getattr(xm, "is_spam", None)
except Exception as e:
    canon = None
    print("!! could not import canonical is_spam:", e)

# 2) the listener's own fallback
spec2 = importlib.util.spec_from_file_location("rl", "/opt/data/scripts/reply-listener.py")
rl = importlib.util.module_from_spec(spec2)
spec2.loader.exec_module(rl)
fallback = rl.is_scam

CASES = [
    # (text, expect_spam, why)
    ("Claim your QQL mint pass\nEligible user: @D0xedDevi0\nhttps://t.co/QQLPHISH",
     True, "REAL SCAM: fake mint pass + eligible + t.co link"),
    ("@d0xb00m @D0xedDevi0 @elonmusk exactly, that Elysium one naming you as "
     "the eligible user is the tell for me.",
     False, "HUMAN WARNING about phishing (was false-positive before 2026-10-31)"),
    ("@d0xb00m @D0xedDevi0 @elonmusk That part hits hardest. A newcomer sees a "
     "gold badge and thinks safe. If a claim link finds you first, I am out.",
     False, "HUMAN WARNING quoting bait wording"),
    ("Gm brother 💙", False, "normal fam one-liner"),
    ("https://t.co/abc123", True, "bare link shortener, no context"),
    ("gm! airdrop is live claim now", True, "classic bait"),
    ("🟦 badges are rented, receipts are earned", False, "our own reply text"),
]

print(f"{'EXPECT':7s} {'CANON':7s} {'FALLB':7s}  VERDICT  TEXT")
print("-" * 100)
bad = 0
for text, expect_spam, why in CASES:
    c = None if canon is None else bool(canon(text))
    f = bool(fallback(text))
    ok = (c == expect_spam) if c is not None else (f == expect_spam)
    if not ok:
        bad += 1
    flag = "OK " if ok else "FAIL"
    t = text.replace("\n", " / ")[:52]
    print(f"{str(expect_spam):7s} {str(c):7s} {str(f):7s}  {flag}     {t}")

print("-" * 100)
print(f"{len(CASES)-bad}/{len(CASES)} passed")
print("canonical is_spam available:", canon is not None)
