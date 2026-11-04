drafts = [
"""🟦 the 7702 gold desk stopped taking single flips. it loops now.
🟦 5 XAU/USD round-trips today, all 18x, 723K a clip: 3.62M cycled, +10,082 gross, ~10 min of exposure.
🟦 re-armed 16:01 UTC: 720,758 short at 3,956.77.
@verantaxyz @base 🟦""",
"""🟦 the 7702 gold desk stopped taking single flips. it loops now.
🟦 5 XAU/USD round-trips today, 18x, 723K a clip: 3.62M of collateral cycled, +10,082 gross.
🟦 but only ~10 minutes in market all day. flat the rest.
🟦 re-armed 16:01 UTC: a 720,758 short at 3,956.77.
@verantaxyz @base 🟦""",
]
for i, t in enumerate(drafts):
    print(f"--- draft {i}: utf16={len(t.encode('utf-16-le'))//2} chars={len(t)}")
    print(t)
    print()
