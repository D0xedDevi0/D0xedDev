#!/usr/bin/env python3
"""Read back an account's own recent posts on X through the credit-free xcli client.

Why: on 2026-11-24 the xurl dev-API route returned 402 (credits depleted) for search
and reads, and xcli's SearchTimeline op returned 404 (stale queryId). The
UserByScreenName / UserTweets ops still worked, so this is the working read-back +
dedup surface for the alpha-wave lanes.

Run it wherever xcli lives (the VPS):
    HOME=/root /opt/data/xcli-venv/bin/python x_my_tweets.py [handle] [count]

Env:
    XCLI_DIR   directory holding xcli.py          (default /opt/data/xcli)
    XCLI_PY    python with xcli's deps            (default: same interpreter)
    XCLI_COOKIES path to the cookie JSON          (default ~/.secrets/x-cookies.json,
                                                  which is what xcli itself reads)

Output: one line per post, newest first:  created_at | id | text
"""
import json
import os
import sys

handle = sys.argv[1] if len(sys.argv) > 1 else "D0xedDevi0"
count = int(sys.argv[2]) if len(sys.argv) > 2 else 20

sys.path.insert(0, os.environ.get("XCLI_DIR", "/opt/data/xcli"))
import xcli as X  # noqa: E402

cookie_path = os.environ.get(
    "XCLI_COOKIES", os.path.expanduser("~/.secrets/x-cookies.json")
)
cookies = None
if os.path.exists(cookie_path):
    cookies = json.load(open(cookie_path))

xs = X.XSession(cookies=cookies, guest=not cookies, verbose=False)

code, data = xs.gql(
    "UserByScreenName",
    extra_vars={"screen_name": handle, "withSafetyModeUserFields": True},
)
if not isinstance(code, int) or code != 200:
    print("UserByScreenName failed:", code, str(data)[:200])
    sys.exit(1)

# user id lives somewhere in the user result; walk for it
uid = None


def find_uid(o):
    global uid
    if isinstance(o, dict):
        if o.get("__typename") == "User" and o.get("rest_id"):
            uid = o["rest_id"]
        for v in o.values():
            find_uid(v)
    elif isinstance(o, list):
        for v in o:
            find_uid(v)


find_uid(data)
if not uid:
    print("could not resolve user id for", handle)
    sys.exit(1)

code, data = xs.gql(
    "UserTweets",
    extra_vars={"userId": uid, "count": count, "includePromotedContent": False,
                "withVoice": False},
)
if not isinstance(code, int) or code != 200:
    print("UserTweets failed:", code, str(data)[:200])
    sys.exit(1)

for p in X.normalize_timeline(data, count):
    print(p.get("created_at"), "|", p.get("id") or p.get("rest_id"), "|",
          (p.get("text") or "").replace("\n", " / "))
