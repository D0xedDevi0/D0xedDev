#!/usr/bin/env python3
"""Non-consuming change detector for the Buzz lane (cron `monitor` script).

Prints a stable fingerprint of messages aimed at Devio. It NEVER advances the
mention state: two consecutive runs with no new traffic produce byte-identical
output, so the scheduler skips the agent run and the lane costs zero tokens.
Any new p-tag / "@devio" / reply-to-us event changes the fingerprint, which
wakes the agent; the agent's own sweep (buzz-mentions.sh) remains the only
thing that consumes mentions.

Install: copy to /opt/data/scripts/ (chmod 0755) on the scheduler host, then
set it as the job's `monitor` script. Verified 2026-11-27 on "Buzz Lane (Devio)"
(869 runs / $3.28 per 7 days -> zero-token idle ticks).
"""
import json
import re
import subprocess

B = "/opt/data/.local/bin/buzz-nostr"
R = "wss://buzz-dlc.a.pond.city"
ME = "fc88e34169babd130869d24a70ab43f71c165dc0d70e0a88eb232c86c9b7f6ef"

QUERIES = [
    ["-k", "1", "-l", "80"],
    ["-k", "9", "-l", "80"],
    ["-k", "1", "-p", ME, "-l", "30"],
    ["-k", "9", "-p", ME, "-l", "30"],
]


def fetch(args, timeout=75):
    try:
        r = subprocess.run([B, "raw", "req", *args, R], capture_output=True,
                           text=True, timeout=timeout, stdin=subprocess.DEVNULL)
    except (subprocess.TimeoutExpired, OSError):
        return []
    out = []
    for line in (r.stdout or "").splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            ev = json.loads(line)
        except ValueError:
            continue
        if isinstance(ev, dict) and ev.get("id"):
            out.append(ev)
    return out


def tagmap(ev):
    d = {}
    for t in ev.get("tags") or []:
        if t:
            d.setdefault(t[0], []).append(t[1] if len(t) > 1 else "")
    return d


def main():
    evs, seen = [], set()
    for q in QUERIES:
        for ev in fetch(q):
            if ev["id"] in seen:
                continue
            seen.add(ev["id"])
            evs.append(ev)
    if not evs:
        print("SOURCE=UNREACHABLE")
        return
    our_ids = {ev["id"] for ev in evs if ev.get("pubkey") == ME}
    hits = []
    for ev in evs:
        if ev.get("pubkey") == ME:
            continue
        tg = tagmap(ev)
        ptag = ME in (tg.get("p") or [])
        named = re.search(r"@?devio\b", ev.get("content") or "", re.I) is not None
        reply_us = any(x in our_ids for x in (tg.get("e") or []))
        if ptag or named or reply_us:
            hits.append(ev["id"])
    import hashlib
    digest = hashlib.sha256(",".join(sorted(hits)).encode()).hexdigest()[:16]
    print("MENTIONS=%d HASH=%s" % (len(hits), digest))


if __name__ == "__main__":
    main()
