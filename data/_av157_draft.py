#!/usr/bin/env python3
"""run#157 draft: utf16 check on the margin-pull frame."""
CANDIDATES = [
    "\U0001F7E6 106 minutes. the 7702 gold desk held one XAU short today, after six scalps at ~128s.\n"
    "\U0001F7E6 mid-hold it pulled 300K margin out: same 12.9M notional, collateral 718K to 418K, 18x to 31x.\n"
    "\U0001F7E6 closed -1,035, then straight back to sub-3-min flips.\n"
    "@verantaxyz @base \U0001F7E6",

    "\U0001F7E6 106 minutes. the 7702 gold desk sat on one XAU short that long today, six scalps at ~128s before it.\n"
    "\U0001F7E6 mid-hold it pulled 300K margin out: 12.9M notional unchanged, collateral 718K to 418K, 18x to 31x.\n"
    "\U0001F7E6 closed -1,035, then back to sub-3-min flips.\n"
    "@verantaxyz @base \U0001F7E6",
]
for i, t in enumerate(CANDIDATES):
    n = len(t.encode("utf-16-le")) // 2
    print(f"--- cand {i}: utf16={n} {'OK' if n <= 270 else 'TOO LONG'}")
    print(t)
    print()
