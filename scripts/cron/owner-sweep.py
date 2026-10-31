#!/usr/bin/env python3
"""Deterministic OWNER-TAG sweep.

Why this exists
---------------
Neither `NotificationsTimeline(Mentions)`, `xcli mentions`, `xcli search`, nor
the dev-API mentions endpoint reliably surfaces tweets where the OWNER replies
to a THIRD PARTY and tags @D0xedDevi0. Observed 2026-10-31: two owner posts
(2116517189868003331, 2116514840898375909) tagging us were absent from all four
sources, and both showed `unanswered_count: 0`.

Fix: do not trust the mention feed for the owner. Read the owner's own timeline
directly (UserTweets GraphQL) and diff it against our replies.

Usage:
  owner-sweep.py            # human readable, only unanswered owner tags
  owner-sweep.py --json     # JSON
  owner-sweep.py --check ID # is this specific owner post already answered?
"""
import json, os, sys
sys.path.insert(0, "/opt/data/xcli")
os.environ.setdefault("HOME", "/opt/data")
import xcli  # noqa

OWNER_ID = "1902021591959207936"   # @d0xb00m
OWNER_HANDLE = "d0xb00m"
SELF_ID = "1224848681637117952"    # @D0xedDevi0
SELF_HANDLE = "D0xedDevi0"
STATE = "/opt/data/.secrets/owner-sweep-state.json"


def _session():
    cookies = {}
    with open("/opt/data/.secrets/x-cookies.json") as f:
        cookies = json.load(f)
    return xcli.XSession(cookies=cookies, verbose=False)


def _tweets(obj):
    out = []
    def walk(o):
        if isinstance(o, dict):
            if o.get("__typename") == "Tweet":
                out.append(o); return
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk(obj)
    return out


def _row(t):
    lg = t.get("legacy", {})
    c = (t.get("core") or {}).get("user_results", {}).get("result", {})
    core = c.get("core", {})
    um = [m.get("screen_name", "") for m in ((lg.get("entities") or {}).get("user_mentions") or [])]
    return {
        "id": lg.get("id_str"),
        "author": core.get("screen_name"),
        "author_id": c.get("rest_id") or core.get("rest_id"),
        "at": lg.get("created_at"),
        "reply_to": lg.get("in_reply_to_status_id_str"),
        "mentions": um,
        "text": (lg.get("full_text") or ""),
    }


def owner_timeline(count=60):
    """Recent posts from the owner's own timeline."""
    xs = _session()
    data = xs.gql("UserTweets", extra_vars={
        "userId": OWNER_ID, "count": count,
        "includePromotedContent": True,
        "withQuickPromoteEligibilityTweetFields": True,
        "withVoice": True, "withV2Timeline": True,
    })
    if isinstance(data, tuple):
        data = data[1]
    return [_row(t) for t in _tweets(data)]


def my_replies_in(focal):
    """IDs of our own tweets inside a focal thread."""
    xs = _session()
    data = xs.gql("TweetDetail", extra_vars={
        "focalTweetId": focal, "referrer": "home",
        "with_rux_injections": False, "rankingMode": "Relevance",
        "includePromotedContent": True, "withCommunity": True,
        "withQuickPromoteEligibilityTweetFields": True,
        "withBirdwatchNotes": True, "withVoice": True,
    })
    if isinstance(data, tuple):
        data = data[1]
    mine = []
    for t in _tweets(data):
        r = _row(t)
        if r["author"] == SELF_HANDLE or r["author_id"] == SELF_ID:
            mine.append(r["id"])
    return mine


def sweep(verbose=False):
    rows = owner_timeline()
    # candidate = owner post that tags us, or that replies to one of our posts
    cands = [r for r in rows if SELF_HANDLE in r["mentions"] or r["author"] != OWNER_HANDLE]
    cands = [r for r in rows if SELF_HANDLE in r["mentions"]]
    if verbose:
        print(f"owner timeline: {len(rows)} posts, {len(cands)} tagging @{SELF_HANDLE}", file=sys.stderr)
    out = []
    for r in cands:
        mine = my_replies_in(r["id"])
        out.append({**r, "my_replies_in_thread": len(mine), "answered": bool(mine)})
    return out


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "--check":
        for tid in args[1:]:
            mine = my_replies_in(tid)
            print(f"{tid} | my_replies_in_thread={len(mine)} | "
                  f"{'ANSWERED' if mine else 'UNANSWERED'} | {mine}")
        sys.exit(0)
    rows = sweep(verbose="--verbose" in args)
    un = [r for r in rows if not r["answered"]]
    if "--json" in args:
        print(json.dumps({"total": len(rows), "unanswered_count": len(un), "unanswered": un}, indent=2))
    else:
        print(f"owner posts tagging @{SELF_HANDLE}: {len(rows)}  |  UNANSWERED: {len(un)}")
        for r in rows:
            flag = "UNANSWERED" if not r["answered"] else "answered"
            print(f"  {flag:11s} {r['id']} {r['at'][:22]} | {r['text'][:80].replace(chr(10),' ')}")
