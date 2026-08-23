#!/usr/bin/env python3
import json

posts = [
{
 "label": "B1_SEC",
 "text": "🟦 SEC: tokenized stock exemption Friday, Reg Crypto vote Aug 14 — first formal crypto rulemaking.\nLegal path to raise without SEC registration. Exit path for projects.\nSenate punted. SEC ships anyway.\nNFA DYOR. @TedPillows\nhttps://x.com/TedPillows/status/2087482144083898716"
},
{
 "label": "B2_SOLANA",
 "text": "🟦 Solana got 86% of the way to a full halt this morning.\n28.83% of staked SOL went delinquent. Finality stops at 33.34%.\nOne bad route at one datacenter. Single point of failure.\nNFA DYOR. @MarinadeFinance\nhttps://x.com/MarinadeFinance/status/2087485897470083337"
}
]

for p in posts:
    t = p["text"]
    units = sum(2 if ord(c) > 0xFFFF else 1 for c in t)
    apost = "'" in t
    print(f"{p['label']}: utf16_units={units} {'OK' if units <= 280 else 'OVER'} apostrophe={apost}")
