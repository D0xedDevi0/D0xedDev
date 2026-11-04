#!/usr/bin/env python3
"""Regression corpus for is_spam() in scripts/cron/x-mentions-complete.py.

WHY: three separate false positives with the same shape -- a real human replying
with a spam WORD in it got dropped from every reporting path (invisible forever):
  1. "capital allocation" (2026-10-22, @ledgersable)      -> ALLOCATION_RE
  2. "If a claim link finds you first, I am out" (10-30, @noyaphuckinbiz) -> CLAIM_BAIT_RE
  3. "naming you as the eligible user is the tell" (10-31, @noyaphuckinbiz) -> ELIGIBLE_RE
Each case below is a transcript sample, not a paraphrase. Add a line whenever a
verdict changes; never edit a fixture to make a patch pass.

Run:  /opt/data/xcli-venv/bin/python /opt/data/D0XEDDEV/tests/test_mentions_spam.py
"""
import importlib.util
import sys

SCRIPT = "/opt/data/scripts/x-mentions-complete.py"

spec = importlib.util.spec_from_file_location("xm_complete", SCRIPT)
xm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(xm)
is_spam = xm.is_spam

SPAM = [
    # phishing, verbatim (thread of 2116331884993241529)
    "Reserve your Elysium Genesis Bridge Pass before Mainnet!\n\nEligible user: @d0xb00m\n\nhttps://t.co/38FZmA3F9u https://t.co/vJ5lg0RP9L",
    "Claim your QQL mint pass\n\nEligible user: @D0xedDevi0\n\nhttps://t.co/Z6QmzJ2rNq  https://t.co/bhhCpVWOrl",
    "Eligible user: @D0xedDevi0 claim your allocation here",
    "you are eligible -- https://t.co/abc123",
    "gm ser, follow back and I'll send you free tokens",
    "verify your wallet to get the airdrop",
    "big promotion, mint now free mint pass",
    "snapshot done, presale opens tomorrow",
]

HUMAN = [
    # verbatim human replies/warnings that must NEVER be classified spam
    "exactly, that Elysium one naming you as the eligible user is the tell for me. a gold badge plus your name in it makes it look hand-picked, and that's what gets someone who's new to click before they check the link. if it found you first, i don't trust it.",
    "If a claim link finds you first, I am out.\nReal drops do not chase you down.\nStay sharp out there.",
    "Hoodamn, same energy.\nA gold badge used to mean something.\nNow it just means they paid for the costume.",
    "Basics still matter, how covering risk?",
    "Machines still need coffee breaks.",
    "that margin buffer is looking real thin",
    "Does the OpenAI API call include raw credentials and full keystroke streams?",
    "Can't kill PXE when a lot of system are booting from the network config. Need to isolate out this into an intranet and VM distribution.",
    "real rewards for builders who ship, not for badge buyers",
]

fail = 0
for t in SPAM:
    got = is_spam(t)
    print(("ok  " if got else "FAIL"), "SPAM expected ->", repr(t[:70]))
    fail += 0 if got else 1
for t in HUMAN:
    got = is_spam(t)
    print(("ok  " if not got else "FAIL"), "HUMAN expected ->", repr(t[:70]))
    fail += 0 if not got else 1

print(f"\n{len(SPAM) + len(HUMAN)} fixtures, {fail} failure(s)")
sys.exit(1 if fail else 0)
