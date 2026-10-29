#!/usr/bin/env python3
"""Fire the run#106 Avantis-agent-watch signal (7702 XAU desk re-arm after 11h idle).

Guards: pre-fire own-post dedupe (normalised, via search from:D0xedDevi0 — never timeline),
same-text retry on the same route with ghost-create check between attempts, and enqueue to
the 30-min autofire drain if every attempt returns a null id.
"""
import json
import os
import re
import subprocess
import sys
import time

TEXT = (
    "\U0001F7E6 the 7702 gold desk sat flat eleven hours, then came back and bled.\n"
    "\U0001F7E6 seven round trips in 84 minutes, pair 21 XAU, every leg 13x.\n"
    "\U0001F7E6 clips stepped down 804K to 779K. net minus 14,436.\n"
    "\U0001F7E6 last two legs green. the day still ends red.\n"
    "@verantaxyz @base \U0001F7E6\U0001F60E"
)
QUEUE = "/opt/data/.secrets/devio-reply-queue.json"
ENV = dict(os.environ)
ENV["HOME"] = "/opt/data"


def norm(t):
    t = re.sub(r"https?://\S+", "", t)
    t = re.sub(r"\b[a-z0-9-]+\.(com|xyz|io|dev|org|net|fi|fun|app|bot)\b\S*", "", t)
    t = re.sub(r"[\s\u2014\u2013-]+", " ", t)
    return t.strip().lower()


def own(n=15):
    p = subprocess.run(["xurl", "search", "from:D0xedDevi0", "-n", str(n)],
                       capture_output=True, text=True, timeout=200, env=ENV)
    try:
        d = json.loads(p.stdout)
    except Exception:
        return None
    items = d.get("data") if isinstance(d, dict) else d
    if isinstance(items, dict):
        items = items.get("data", [])
    return items if isinstance(items, list) else None


def fire():
    p = subprocess.run(["xurl", "post", TEXT], capture_output=True, text=True,
                       timeout=300, env=ENV)
    out = (p.stdout or "") + (p.stderr or "")
    try:
        d = json.loads(out)
    except Exception:
        return None, out[:400]
    data = d.get("data") or {}
    tid = data.get("id")
    if not tid:
        raw = (((data.get("raw") or {}).get("data") or {}).get("create_tweet") or {})
        tid = ((raw.get("tweet_results") or {}).get("result") or {}).get("rest_id")
    if not tid:
        ids = data.get("ids")
        if isinstance(ids, list) and ids:
            tid = ids[0]
    return tid, out[:400]


# ---- pre-fire dedupe ----
mine = own()
if mine is None:
    print("DEDUPE: own-post read unavailable — proceeding but will ghost-check")
else:
    want = norm(TEXT)
    pref = want[:40]
    for t in mine:
        txt = t.get("text", "")
        if norm(txt) == want:
            print("DEDUPE HIT (exact) — already live id=%s; aborting" % t.get("id"))
            sys.exit(0)
        if norm(txt)[:40] == pref:
            print("DEDUPE HIT (40-char prefix) — id=%s; aborting" % t.get("id"))
            sys.exit(0)
    print("DEDUPE OK against %d own posts (newest %s)" % (len(mine), mine[0].get("created_at") if mine else "?"))

for attempt in range(1, 5):
    tid, out = fire()
    if tid:
        print("SUCCESS id=%s attempt=%d" % (tid, attempt))
        sys.exit(0)
    print("attempt %d no id: %s" % (attempt, out))
    time.sleep(35)
    m = own()
    hit = None
    if m:
        want = norm(TEXT)
        for t in m:
            if norm(t.get("text", "")) == want:
                hit = t.get("id")
                break
    if hit:
        print("GHOST id=%s (landed despite null id)" % hit)
        sys.exit(0)
    print("no ghost copy found; retrying same text")

print("ALL ATTEMPTS FAILED — enqueueing for the 30-min drain")
try:
    q = json.load(open(QUEUE))
    if not isinstance(q, list):
        q = []
except Exception:
    q = []
q.append({"text": TEXT})
json.dump(q, open(QUEUE, "w"), indent=1)
print("QUEUED len=%d" % len(q))
sys.exit(2)
