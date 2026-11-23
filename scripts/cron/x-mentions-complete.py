#!/usr/bin/env python3
"""Complete credit-free mention discovery for @D0xedDevi0.

WHY THIS EXISTS
---------------
Two independent bugs made us silently miss replies (confirmed 2026-09-12):

1. `NotificationsTimeline(timeline_type="Mentions")` (what `xurl mentions` uses)
   serves a FROZEN page for ~20h at a time. On 2026-09-12 15:00Z it still
   returned nothing newer than Sep 11 19:16Z, while real mentions existed.
   First observed 2026-09-10 (see mentions-freshness.py).
2. SearchTimeline `to:D0xedDevi0` is capped at ~20 rows and ranked by
   relevance/engagement, not recency, so low-engagement replies ("Based 💙",
   "Gm brother") fall out of the window and are never seen.

`NotificationsTimeline(timeline_type="All")` stays fresh (same call, different
timeline) and carries full entities.user_mentions, so we mine that as the
primary source and keep Mentions as a secondary. No dev-API credits involved.

USAGE
-----
  x-mentions-complete.py                 # new replies, human readable (silent if none)
  x-mentions-complete.py --json          # new replies as JSON (for agent crons)
  x-mentions-complete.py --all           # include already-seen
  x-mentions-complete.py --bootstrap     # mark current set seen, print nothing
  x-mentions-complete.py --self-test     # prove the source returns the live feed
  x-mentions-complete.py --check ID..    # authoritative open-loop verdict for tweet ids

Exit codes: 0 ok (incl. idle), 2 source looks stale/empty, 1 hard error.
"""
import argparse
import json
import os
import sys
import time
from datetime import datetime, timezone

# --- interpreter shim -------------------------------------------------------
# Some callers (agent-cron prompts, ad-hoc shells) invoke this as plain
# `python3 x-mentions-complete.py`. System python3 has no `requests`, so the
# `import xcli` below dies and the sweep silently returns nothing. Re-exec
# under the xcli venv so both invocation styles work identically.
try:
    import requests  # noqa: F401
    import bs4  # noqa: F401  (xcli.py imports this; probe it too or the shim
                # lets a system-python run through and dies at `import xcli`)
except ModuleNotFoundError:
    _VENV_PY = "/opt/data/xcli-venv/bin/python"
    _VENV_PREFIX = "/opt/data/xcli-venv"
    if os.path.exists(_VENV_PY) and not sys.prefix.startswith(_VENV_PREFIX):
        os.execv(_VENV_PY, [_VENV_PY, os.path.abspath(__file__), *sys.argv[1:]])

sys.path.insert(0, "/opt/data/xcli")
os.environ.setdefault("XCLI_COOKIES", "/opt/data/.secrets/x-cookies.json")

import xcli  # noqa: E402

SELF_ID = "1224848681637117952"
SELF_HANDLE = "D0xedDevi0"
# The HUMAN OPERATOR (@d0xb00m). His tags are PRIORITY and must never be
# filtered. 2026-10-31 root-cause: this id sat in ALT_IDS as a "deployer alt",
# so every owner tag was silently deleted from BOTH the `new` and `unanswered`
# funnels before any consumer saw it -- the real cause of "you hate responding
# to me". The incident that motivated the mute (an auto-reply aimed at a
# months-old owner post, 2115549222090989858) is the correct thing to prevent;
# the UNANSWERED_H freshness window already does that. Never mute the operator.
OWNER_ID = "1902021591959207936"    # @d0xb00m
OWNER_HANDLE = "d0xb00m"
# Our own sibling/alt accounts: they tag @D0xedDevi0 but replying to them is
# talking to ourselves (2026-10-29: an auto-replier tick drafted+posted a reply
# to an old self-post). Filtered out of every source funnel below, so they
# never surface as new/unanswered mentions again. OWNER_ID must NEVER be added
# here -- that silently mutes the human operator.
ALT_IDS = set()
STATE = "/opt/data/D0XEDDEV/mentions-complete-state.json"
MAX_SEEN = 3000
STALE_H = 3.0
# A mention older than this is historic noise, not an open loop. Raised
# 24 -> 48 on 2026-10-13: NotificationsTimeline lag was measured at 24-27h, so
# a 24h window silently expired mentions before the feed ever surfaced them.
UNANSWERED_H = 48.0
ANSWERED_WINDOW_LIMIT = 60

# Airdrop / engagement-farm patterns -> never report
import re  # noqa: E402

SCAM_RE = re.compile(
    r"(follow\s*back|dm me|send me (a )?dm|let'?s connect|more (exposure|eyes)|"
    r"\bclaim(?:able)?\b|\bairdrops?\b|\beligible\b|\bsnapshot\b|\bpresales?\b|free tokens|"
    r"verify .*wallet|mint .*free|promotion|shill)",
    re.IGNORECASE,
)

# The same bait set MINUS the claim word. Every one of these is bait on its own,
# so a hit is spam with no further context needed.
BAIT_WORDS_RE = re.compile(
    r"(follow\s*back|dm me|send me (a )?dm|let'?s connect|more (exposure|eyes)|"
    r"\bclaimable\b|\bairdrops?\b|\bsnapshot\b|\bpresales?\b|free tokens|"
    r"verify .*wallet|mint .*free|promotion|shill)",
    re.IGNORECASE,
)
CLAIM_RE = re.compile(r"\bclaim\b", re.IGNORECASE)
# Bait SHAPE that turns a bare "claim" into a phishing ask rather than someone
# warning about one: "claim your/now/at/it ...", any link, or allocation talk.
CLAIM_BAIT_RE = re.compile(
    r"(claim\s*(?:your|yours|now|here|it|at|:)|https?://|t\.co/|allocat)",
    re.IGNORECASE,
)

# "allocation" on its own is a false-positive magnet: a genuine question about
# *capital allocation* in one of our @verantaxyz threads matched SCAM_RE and was
# dropped from BOTH reporting paths (`new` and `unanswered`) -- invisible forever
# (observed 2026-10-22, @ledgersable; 1 false positive in 93 dev-API mentions).
# It only signals airdrop spam next to claim-ish wording, so require that context.
ALLOCATION_RE = re.compile(
    r"(?:claim\w*|eligible|snapshot|free)\b[^.!?\n]{0,40}\ballocation\b"
    r"|\ballocation\b[^.!?\n]{0,20}\b(?:claim\w*|eligible|snapshot)\b",
    re.IGNORECASE,
)


# "eligible" on its own is the third instance of the same false positive, and
# the reason the bare word list was retired: Blueprint-family phishing writes
# "Eligible user: @you" plus a link, while the humans *warning about that
# phishing* write "the eligible user is the tell" -- @noyaphuckinbiz did exactly
# that at 2026-10-31 00:50Z, answering our Halloween thread, and the bare word
# dropped the reply before any reporting path could see it. Bait copy names you
# as eligible NEXT TO a link/handle/claim ask; a warning does not.
ELIGIBLE_RE = re.compile(
    r"\beligible\b[^.!?\n]{0,40}(?:https?://|t\.co/|@\w+|claim\w*)"
    r"|(?:https?://|t\.co/|claim\w*)[^.!?\n]{0,40}\beligible\b",
    re.IGNORECASE,
)


def is_spam(text, author_id=None):
    """Spam verdict shared by every reporting path (`new` + open loops).

    NEVER spam-classify the owner (@d0xb00m, OWNER_ID). He promotes his own
    projects in exactly the shape a shill uses ("claim your spot" +
    launch hype), so the filters ate a real owner tag (tweet
    2124835971980034318, 2026-11-23) -- it vanished from BOTH `new` and
    `unanswered` and the owner-priority guarantee never fired. Owner tags
    are exempt from every content filter; that is not negotiable.
    """
    if author_id is not None and str(author_id) == OWNER_ID:
        return False
    text = text or ""
    if BAIT_WORDS_RE.search(text) or ALLOCATION_RE.search(text):
        return True
    # Bare "eligible" needs bait shape too -- see ELIGIBLE_RE above (2026-10-31).
    if ELIGIBLE_RE.search(text):
        return True
    # A bare "claim" is a false-positive magnet too, same shape as "allocation"
    # above: @noyaphuckinbiz replying in our Halloween phishing thread --
    # "If a claim link finds you first, I am out" (2026-10-30) -- matched the
    # old `\bclaim(?:able)?\b` and was dropped from every reporting path, so a
    # real fam reply went unanswered-in-report. Phishing copy ASKS you to claim
    # something; a warning to others only mentions the word. Require bait shape.
    return bool(CLAIM_RE.search(text) and CLAIM_BAIT_RE.search(text))


def fetch(ttype, count):
    xs = xcli.XSession(cookies=json.load(open("/opt/data/.secrets/x-cookies.json")))
    code, data = xs.gql("NotificationsTimeline",
                        extra_vars={"timeline_type": ttype, "count": count})
    if code != 200:
        raise RuntimeError(f"NotificationsTimeline({ttype}) -> {code}")
    return xcli.normalize_timeline(data, count), data


def author_handles(raw):
    """rest_id -> screen_name for every User node in a timeline payload."""
    handles = {}

    def walk(o):
        if isinstance(o, dict):
            if o.get("__typename") == "User" and o.get("rest_id"):
                sn = ((o.get("core") or {}).get("screen_name")
                      or (o.get("legacy") or {}).get("screen_name"))
                if sn:
                    handles[str(o["rest_id"])] = sn
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(raw)
    return handles


def mentions_of_self(tweets):
    out = []
    for t in tweets:
        if str(t.get("author_id")) == SELF_ID:
            continue
        um = ((t.get("entities") or {}).get("user_mentions")) or []
        handles = {str(u.get("screen_name", "")).lower() for u in um}
        if SELF_HANDLE.lower() in handles:
            out.append(t)
    return out


# --- dev-API mentions endpoint (third source, strictly additive) ------------
# Verified 2026-10-13: NotificationsTimeline(All)+SearchTimeline both reported
# a newest mention of Oct 12 11:12Z while `/2/users/{self}/mentions` still
# returned a fresh reply to our sandbox post from Oct 12 14:01Z -- 11 mentions
# the feed had silently dropped. The endpoint is a rolling window of its own
# and can 402 when dev-API credits run out, so it is merged in and never
# depended on: any failure returns [] and the other two sources stand.
XURL_BIN = "/opt/data/.local/bin/xurl"
DEVAPI_MENTIONS = ("/2/users/{uid}/mentions?max_results=100"
                   "&tweet.fields=created_at,author_id,text,conversation_id,"
                   "in_reply_to_user_id")

# Parents our own account has replied to, straight from the dev-API post list.
# `own_reply_targets()` asks this of SearchTimeline(from:SELF), which is
# relevance-ranked and capped: when it misses our recent replies, mentions we
# already answered resurface as "unanswered" in the text report (observed
# 2026-11-01: 6-10 listed as open, every one of them verified answered by
# referenced_tweets). This leg asks the same question of a complete, paginated
# endpoint. Additive only -- any failure returns set() and the cookie-only path
# stands on its own, so a dev-API 402 can never turn into a false "open" claim.
DEVAPI_OWN_POSTS = ("/2/users/{uid}/tweets?max_results=100&exclude=retweets"
                    "&tweet.fields=created_at,referenced_tweets")
OWN_REPLY_API_PAGES = 2


def own_reply_targets_api(pages=OWN_REPLY_API_PAGES):
    """Ground-truth set of parent tweet ids our own account replied to."""
    out, tok = set(), None
    for _ in range(max(1, pages)):
        url = DEVAPI_OWN_POSTS.format(uid=SELF_ID)
        if tok:
            url += "&pagination_token=" + str(tok)
        payload = _xurl_json(url)
        if not payload:
            break
        for r in payload.get("data") or []:
            for ref in r.get("referenced_tweets") or []:
                if ref.get("type") == "replied_to" and ref.get("id"):
                    out.add(str(ref["id"]))
        tok = (payload.get("meta") or {}).get("next_token")
        if not tok:
            break
    return out


def _xurl_json(url, timeout=90):
    """GET a dev-API path through xurl. Returns None on any failure."""
    import subprocess
    if not os.path.exists(XURL_BIN):
        return None
    env = dict(os.environ)
    env.setdefault("HOME", "/opt/data")
    try:
        p = subprocess.run([XURL_BIN, url], capture_output=True, text=True,
                           timeout=timeout, env=env)
        return json.loads(p.stdout or "{}")
    except Exception:
        return None


def fetch_devapi():
    """Mentions of self from the dev-API endpoint, normalised to our shape."""
    payload = _xurl_json(DEVAPI_MENTIONS.format(uid=SELF_ID))
    if not payload:
        return []
    out = []
    for r in payload.get("data") or []:
        aid = str(r.get("author_id") or "")
        if not aid or aid == SELF_ID or not r.get("id"):
            continue
        ca = r.get("created_at") or ""
        dt = None
        for fmt in ("%Y-%m-%dT%H:%M:%S.%fZ", "%Y-%m-%dT%H:%M:%SZ"):
            try:
                dt = datetime.strptime(ca, fmt)
                break
            except Exception:
                continue
        if dt is None:
            continue
        out.append({
            "id": str(r["id"]),
            "author_id": aid,
            "text": r.get("text") or "",
            "created_at": dt.strftime("%a %b %d %H:%M:%S +0000 %Y"),
            "conversation_id": str(r.get("conversation_id") or ""),
            "_devapi": True,
        })
    return out


def fetch_search_mentions(count=40):
    """Replies-to-self from SearchTimeline `to:SELF` (Latest). Additive only.

    2026-10-19: NotificationsTimeline(All)+Mentions sat at 17:37Z for 1.5h while
    SearchTimeline already knew about an 18:38Z reply-to-self -- and the dev-API
    net that used to catch exactly this was simultaneously dead (402, credits
    depleted), so the drop was invisible to `new` and only showed up as a
    FEED_LAGS note in --self-test. Search is relevance-ranked and capped, so it
    under-reports and is never trusted as *the* source; merged in like devapi.
    Read-only, no dev-API credits.
    """
    xs = xcli.XSession(cookies=json.load(open("/opt/data/.secrets/x-cookies.json")))
    code, data = xs.gql("SearchTimeline", extra_vars={
        "rawQuery": f"to:{SELF_HANDLE}", "count": count,
        "product": "Latest", "querySource": "typed_query"}, method="POST")
    if code != 200:
        raise RuntimeError(f"SearchTimeline(to:{SELF_HANDLE}) -> {code}")
    out = []
    for t in mentions_of_self(xcli.normalize_timeline(data, count)):
        t["_search"] = True
        out.append(t)
    return out, data


# --- 5th source: own-post thread sweep (strictly additive) -------------------
# 2026-10-26: a genuine human reply (@0xArseneLupin, "100x leverage on 100K is a
# bold bet", 06:33Z) to our XAU/USD post came back from NONE of the four
# sources. NotificationsTimeline(All) bundles a conversation and only carried
# the newest reply in that thread (farrynft 06:37Z) while dropping the one
# before it; Mentions was frozen; dev-API is 402 (credits depleted);
# SearchTimeline `to:SELF` is relevance-ranked and capped, so it returned
# 60-85h-old mentions and still missed the 1h-old reply. TweetDetail on the
# parent post returned it immediately. So: read each of our own recent posts'
# conversations directly and pick up other people's replies.
SWEEP_H = 48.0
# 2026-11-01: at our posting volume (10+ posts/day) a 10-post cap only
# reached back ~9h, so replies to slightly older posts never entered the
# sweep at all (two real mentions, 8h and 9.7h old, were missed and only
# appeared via SearchTimeline). 30 posts still keeps this bounded to one
# GQL read per post, newest-first, and SWEEP_H caps the age anyway.
SWEEP_MAX_POSTS = 30


def fetch_own_reply_sweep(hours=SWEEP_H, max_posts=SWEEP_MAX_POSTS):
    """Replies to OUR OWN posts, straight from each post's TweetDetail.

    Deliberately bounded: one GQL read per own post inside the window, newest
    first, capped at ``max_posts``, so a busy day can never turn this into a
    read flood. Any per-post failure is skipped -- the other four sources stand
    on their own. Read-only, no dev-API credits.
    """
    xs = xcli.XSession(cookies=json.load(open("/opt/data/.secrets/x-cookies.json")))
    code, data = xs.gql("SearchTimeline", extra_vars={
        "rawQuery": f"from:{SELF_HANDLE}", "count": 40,
        "product": "Latest", "querySource": "typed_query"}, method="POST")
    if code != 200:
        raise RuntimeError(f"SearchTimeline(from:{SELF_HANDLE}) -> {code}")
    now = time.time()
    own = [t for t in xcli.normalize_timeline(data, 40) if t.get("id")]
    own = [t for t in own if (now - ts(t)) / 3600.0 <= hours]
    own = sorted(own, key=ts, reverse=True)[:max_posts]
    out, raws, seen = [], [], set()
    for parent in own:
        pid = str(parent["id"])
        try:
            c, det = xs.gql("TweetDetail", extra_vars={
                "focalTweetId": pid, "with_rux_injections": False,
                "rankingMode": "Relevance", "includePromotedContent": False,
                "withCommunity": True,
                "withQuickPromoteEligibilityTweetFields": True,
                "withBirdwatchNotes": True, "withVoice": True}, method="GET")
        except Exception:
            continue
        if c != 200 or not det:
            continue
        raws.append(det)
        for t in mentions_of_self(xcli.normalize_timeline(det, 200)):
            if str(t["id"]) in seen:
                continue
            seen.add(str(t["id"]))
            t["_sweep"] = True
            out.append(t)
    return out, raws



def resolve_handles(ids):
    """author_id -> screen_name for authors the timeline payloads lacked."""
    ids = [str(i) for i in ids if i and str(i) != SELF_ID]
    if not ids:
        return {}
    out = {}
    for i in range(0, len(ids), 100):
        chunk = ids[i:i + 100]
        payload = _xurl_json("/2/users?ids=" + ",".join(chunk)
                             + "&user.fields=username", timeout=60)
        for u in (payload or {}).get("data") or []:
            if u.get("username") and u.get("id"):
                out[str(u["id"])] = u["username"]
    return out


def ts(t):
    try:
        return time.mktime(time.strptime(t["created_at"], "%a %b %d %H:%M:%S +0000 %Y"))
    except Exception:
        return 0.0


def own_newest_age_h(limit=20):
    """Age (hours) of the newest post on our own profile timeline.

    Distinguishes a frozen notification feed from a genuinely quiet account:
    if we posted recently but the notification timeline newest entry is much
    older, the feed is serving a frozen page. Read-only, no extra credits.
    """
    xs = xcli.XSession(cookies=json.load(open("/opt/data/.secrets/x-cookies.json")))
    code, data = xs.gql("UserTweets", extra_vars={
        "userId": SELF_ID, "count": limit, "includePromotedContent": False,
        "withQuickPromoteEligibilityTweetFields": False, "withVoice": False,
        "withV2Timeline": True})
    if code != 200:
        raise RuntimeError(f"UserTweets -> {code}")
    items = xcli.normalize_timeline(data, limit)
    newest = max((ts(t) for t in items), default=0.0)
    return (time.time() - newest) / 3600.0 if newest else 999.0


def search_newest_mention_age_h():
    """Independent recency probe: SearchTimeline `to:SELF`, Latest.

    The notification feed can legitimately look 'stale' while a zero-engagement
    post sits in the gap, so age alone proves nothing. This asks a *different*
    endpoint for the newest reply-to-self and lets the caller compare.
    Capped at ~20 rows and relevance-ranked, so it under-reports: it can prove
    the feed TRACKS, never that it is frozen. Read-only, no dev-API credits.
    """
    xs = xcli.XSession(cookies=json.load(open("/opt/data/.secrets/x-cookies.json")))
    code, data = xs.gql("SearchTimeline", extra_vars={
        "rawQuery": f"to:{SELF_HANDLE}", "count": 20,
        "product": "Latest", "querySource": "typed_query"}, method="POST")
    if code != 200:
        raise RuntimeError(f"SearchTimeline -> {code}")
    got = [t for t in mentions_of_self(xcli.normalize_timeline(data, 20))]
    if not got:
        return 999.0, None
    got.sort(key=ts, reverse=True)
    return (time.time() - ts(got[0])) / 3600.0, got[0]["id"]


def own_reply_targets(limit=ANSWERED_WINDOW_LIMIT):
    """IDs our own account has replied to, from our own post list.

    The seen-state answers "did we surface this?", never "did we answer it?".
    `new` therefore stays empty forever once an ID is seen, even if nobody ever
    replied. This asks a different question of a different endpoint: which
    parent IDs do our own replies point at? Read-only, no dev-API credits.
    """
    xs = xcli.XSession(cookies=json.load(open("/opt/data/.secrets/x-cookies.json")))
    code, data = xs.gql("SearchTimeline", extra_vars={
        "rawQuery": f"from:{SELF_HANDLE}", "count": limit,
        "product": "Latest", "querySource": "typed_query"}, method="POST")
    if code != 200:
        raise RuntimeError(f"SearchTimeline(from:{SELF_HANDLE}) -> {code}")
    out = set()
    # (conversation_id, screen_name) pairs we have answered. Replying to one
    # tweet in a thread silences the rest of THAT AUTHOR's tweets in that
    # thread -- but never counts as answering someone else, and never counts
    # our own thread replies to ourselves as answering a mention.
    pairs = {}

    def walk(o):
        if isinstance(o, dict):
            if o.get("__typename") == "Tweet" and o.get("rest_id"):
                l = o.get("legacy") or {}
                rt = l.get("in_reply_to_status_id_str")
                if rt:
                    out.add(str(rt))
                    who = (l.get("in_reply_to_screen_name") or "").lower()
                    self_id = l.get("id_str") or str(o["rest_id"])
                    cid = l.get("conversation_id_str") or self_id
                    if who:
                        key = (str(cid), who)
                        at = ts({"created_at": l.get("created_at") or ""})
                        if at >= pairs.get(key, 0.0):
                            pairs[key] = at
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(data)
    return out, pairs


# Read-health counters. A transient GQL failure must never masquerade as a
# verdict: `find_answer` returning None means "no answer found", which is only
# trustworthy when the underlying reads actually succeeded. `--check` reads
# these to label a failed read UNKNOWN instead of OPEN.
READ_HEALTH = {"tweetdetail_fail": 0, "search_fail": 0}


def reset_read_health():
    READ_HEALTH["tweetdetail_fail"] = 0
    READ_HEALTH["search_fail"] = 0


def find_answer(session, mention):
    """The tweet id that answers this mention, or None if it is still open.

    This is the ONE authoritative oracle for "did we answer this?". Never
    re-derive open loops from `from:{SELF_HANDLE}`: SearchTimeline caps that
    window at ~20 relevance-ranked rows, so it misses every reply older than
    our last ~20 posts and reports ANSWERED mentions as open (2026-11-02: an
    agent cross-check on that basis double-replied to 8 already-answered
    mentions, 3 of them owner tags). Use `--check <id>` instead.

    ``own_reply_targets`` asks SearchTimeline for our own posts, which caps at
    20 rows no matter what ``count`` says -- so any reply older than our last
    ~20 posts reads as an open loop forever (observed 2026-09-14: the @_Niss0
    mention showed up as unanswered although we had answered it 13h earlier).
    TweetDetail returns the whole conversation, which answers the question
    directly. One read per candidate, no dev-API credits.
    """
    # Transient GQL failures (429/5xx/timeout) used to be read as "no reply in
    # thread", which re-surfaced ALREADY-ANSWERED mentions as open loops on the
    # next run (observed 2026-10-15: four mentions we had answered 20-45h
    # earlier -- @getagentcap, @ledgersable, @mansell2345678, @PCMedicalist --
    # were listed as unanswered by an --all sweep while a direct call on the
    # same ids returned True). Retry before concluding; only give up after the
    # reads genuinely fail, and then still stay conservative (False = report).
    code, data = None, None
    for _attempt in range(3):
        try:
            code, data = session.gql("TweetDetail", extra_vars={
                "focalTweetId": mention["id"], "with_rux_injections": False,
                "rankingMode": "Relevance", "includePromotedContent": False,
                "withCommunity": True, "withQuickPromoteEligibilityTweetFields": True,
                "withBirdwatchNotes": True, "withVoice": True})
        except Exception:
            code, data = None, None
        if code == 200 and data:
            break
        time.sleep(2 + 2 * _attempt)
    if code != 200 or not data:
        READ_HEALTH["tweetdetail_fail"] += 1
        return None   # unknown -> caller keeps reporting it (conservative)
    who = (mention.get("author") or "").lower()
    nodes = []
    node_at = {}   # tweet id -> created_at, to order our reply against the mention

    def walk(o):
        if isinstance(o, dict):
            if o.get("__typename") == "Tweet" and o.get("rest_id"):
                l = o.get("legacy") or {}
                try:
                    sn = (o["core"]["user_results"]["result"]["core"]
                          ["screen_name"])
                except Exception:
                    sn = ""
                nodes.append((str(o["rest_id"]), str(l.get("user_id_str") or ""),
                              (sn or "").lower(),
                              l.get("in_reply_to_status_id_str"),
                              str(l.get("conversation_id_str") or "")))
                node_at[str(o["rest_id"])] = l.get("created_at") or ""
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(data)
    if not nodes:
        return None
    cid = str(mention.get("conversation_id") or "")
    peer_ids = {n[0] for n in nodes
                if who and not who.isdigit() and n[2] == who}
    # A reply we posted BEFORE the mention cannot have answered it. Only
    # ordering-blind pair matching is wrong here: we answered @0xRetroByte at
    # 14:51 and they replied to US at 14:53 with a question, which the old
    # "answer to the same author" rule marked answered and silently dropped
    # (observed 2026-09-16). Unknown our-reply time while the mention time is
    # known counts as NOT answered -> surface it rather than hide it.
    m_time = ts(mention) if mention.get("created_at") else 0.0

    def _answers_mention(nid):
        if not m_time:
            return True                      # no clock -> keep legacy behaviour
        return ts({"created_at": node_at.get(nid, "")}) >= m_time

    for nid, uid, _sn, rt, ncid in nodes:
        if uid != SELF_ID or not rt:
            continue
        if str(rt) == str(mention["id"]):          # direct answer
            return nid
        if str(rt) in peer_ids:                    # answer to the same author
            if _answers_mention(nid):
                return nid
        if cid and ncid == cid and who and not who.isdigit():
            # same thread and the reply targets a tweet in this conversation
            if any(str(rt) == n[0] and n[2] == who for n in nodes):
                if _answers_mention(nid):
                    return nid

    # Fallback: TweetDetail returns the focal tweet plus its *ancestors* only,
    # so a reply we posted below the mention (thread tail) is invisible here.
    # Ask a second endpoint for our replies to this author and match them back
    # to this conversation. (Observed 2026-09-14: six @d0xb00m thread replies
    # stayed listed as open loops although we answered that thread twice 34 min
    # later -- the from: window is ~16 rows and our reply had aged out.)
    if cid and who and not who.isdigit():
        try:
            code, data = session.gql("SearchTimeline", extra_vars={
                "rawQuery": f"from:{SELF_HANDLE} to:{who}", "count": 20,
                "product": "Latest", "querySource": "typed_query"}, method="POST")
        except Exception:
            READ_HEALTH["search_fail"] += 1
            return None
        if code != 200:
            READ_HEALTH["search_fail"] += 1
            return None
        known = {n[0] for n in nodes}
        mine = []

        def walk_own(o):
            if isinstance(o, dict):
                if o.get("__typename") == "Tweet" and o.get("rest_id"):
                    l = o.get("legacy") or {}
                    if str(l.get("user_id_str") or "") == SELF_ID:
                        mine.append((str(l.get("in_reply_to_status_id_str") or ""),
                                     str(l.get("conversation_id_str") or ""),
                                     l.get("created_at") or "",
                                     str(l.get("id_str") or o["rest_id"])))
                for v in o.values():
                    walk_own(v)
            elif isinstance(o, list):
                for v in o:
                    walk_own(v)

        walk_own(data)
        for rt, ncid, at, rid in mine:
            our_time = ts({"created_at": at})
            if m_time and our_time < m_time:
                continue                     # older than the mention -> not an answer
            if rt and (rt == str(mention["id"]) or rt in known):
                return rid
            if ncid and ncid == cid:
                return rid
    return None


def answered_in_thread(session, mention):
    """Back-compat boolean wrapper around :func:`find_answer`."""
    return find_answer(session, mention) is not None


def mention_meta(session, tid):
    """Normalised mention dict for one tweet id (author, time, conversation)."""
    code, data = None, None
    for _attempt in range(3):          # 429/5xx are transient -- retry first
        try:
            code, data = session.gql("TweetDetail", extra_vars={
                "focalTweetId": str(tid), "with_rux_injections": False,
                "rankingMode": "Relevance", "includePromotedContent": False,
                "withCommunity": True, "withQuickPromoteEligibilityTweetFields": True,
                "withBirdwatchNotes": True, "withVoice": True})
        except Exception:
            code, data = None, None
        if code == 200 and data:
            break
        time.sleep(2 + 2 * _attempt)
    if code != 200 or not data:
        READ_HEALTH["tweetdetail_fail"] += 1
        return None
    found = {}

    def walk(o):
        if isinstance(o, dict):
            if (not found and o.get("__typename") == "Tweet"
                    and str(o.get("rest_id")) == str(tid)):
                l = o.get("legacy") or {}
                try:
                    sn = o["core"]["user_results"]["result"]["core"]["screen_name"]
                except Exception:
                    sn = ""
                found.update({"id": str(tid), "author": sn,
                              "author_id": str(l.get("user_id_str") or ""),
                              "created_at": l.get("created_at") or "",
                              "conversation_id": str(l.get("conversation_id_str") or ""),
                              "text": l.get("full_text") or ""})
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(data)
    return found or None


def conversation_ids(raw):
    """rest_id -> conversation_id_str for every Tweet node in a payload."""
    out = {}

    def walk(o):
        if isinstance(o, dict):
            if o.get("__typename") == "Tweet" and o.get("rest_id"):
                l = o.get("legacy") or {}
                cid = l.get("conversation_id_str")
                if cid:
                    out[str(o["rest_id"])] = str(cid)
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(raw)
    return out


def open_mentions(got, replied):
    """Mentions of self inside UNANSWERED_H with no self-reply -> open loops.

    A mention counts as answered if we replied to it directly, or to another
    tweet by the same author in the same conversation AND our reply is newer
    than the mention (one reply answers that person's thread up to that point
    -- but never someone else's, and never a question they ask us afterwards). Non-spam only, newest first. Returns [] when `replied` is None so
    an upstream failure can never be reported as "everyone is answered".
    """
    if replied is None:
        return []
    answered_ids, answered_pairs = replied
    now = time.time()
    out = []
    for t in got:
        if t["id"] in answered_ids:
            continue
        who = (t.get("author") or "").lower()
        key = None
        if t.get("conversation_id") and who:
            key = (str(t["conversation_id"]), who)
        if key is not None:
            if isinstance(answered_pairs, dict):
                # Only a reply that came AFTER the mention answers it. A reply
                # we sent earlier in the same thread does not. (Observed
                # 2026-09-16: @0xRetroByte replied to OUR tweet with a question
                # 2 min after our thread reply; the old pair test marked the
                # whole author+thread answered and silently dropped it.)
                replied_at = answered_pairs.get(key)
                if replied_at is not None and replied_at >= ts(t):
                    continue
            elif key in answered_pairs:
                continue
        if (now - ts(t)) / 3600.0 > UNANSWERED_H:
            continue
        if is_spam(t.get("text"), t.get("author_id")):
            continue
        out.append(t)
    return sorted(out, key=ts, reverse=True)


OPEN_IGNORE_FILE = "/opt/data/D0XEDDEV/mentions-open-ignore.json"


def _apply_open_ignore(open_loops):
    """Drop mentions we have deliberately chosen NOT to answer.

    Some open loops are closed by decision, not by a reply: shotgun tag-chains
    (a 15-handle giveaway tag with no question aimed at us) and our own alt
    accounts. Without this they resurface as "unanswered" on every run forever.
    File shape: {"ids": ["<tweet_id>", ...], "why": {"<tweet_id>": "reason"}}
    (a bare JSON list is also accepted).
    """
    try:
        with open(OPEN_IGNORE_FILE) as f:
            data = json.load(f)
    except Exception:
        return open_loops
    if isinstance(data, dict):
        ids = set(str(i) for i in (data.get("ids") or []))
    elif isinstance(data, list):
        ids = set(str(i) for i in data)
    else:
        return open_loops
    if not ids:
        return open_loops
    return [t for t in open_loops if str(t.get("id")) not in ids]


def load_state():
    if os.path.exists(STATE):
        try:
            return json.load(open(STATE))
        except Exception:
            pass
    return {"seen": []}


def save_state(state):
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    state["seen"] = state["seen"][-MAX_SEEN:]
    json.dump(state, open(STATE, "w"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--bootstrap", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--source-health", action="store_true")
    ap.add_argument("--no-mark", action="store_true",
                    help="read-only consumer: do NOT write the seen-state")
    ap.add_argument("--count", type=int, default=80)
    ap.add_argument("--check", nargs="+", metavar="TWEET_ID",
                    help="authoritative open-loop verdict for mention ids: did we "
                         "already reply in-thread? Use this instead of re-deriving "
                         "open loops from the capped `xurl search from:` window")
    args = ap.parse_args()

    if args.check:
        # Diagnostic path: answers the ONE question a consumer must not guess,
        # using the same in-thread oracle the sweep itself uses. Read-only --
        # never touches the seen-state, never posts anything.
        try:
            session = xcli.XSession(
                cookies=json.load(open("/opt/data/.secrets/x-cookies.json")))
        except Exception as e:
            print(json.dumps({"status": "error", "reason": f"session: {e}"}))
            return 1
        try:
            api_targets = own_reply_targets_api()
        except Exception:
            api_targets = set()
        checks = []
        for tid in args.check:
            tid = str(tid)
            meta = mention_meta(session, tid)
            if not meta:
                checks.append({"id": tid, "verdict": "unknown",
                               "reason": "TweetDetail unavailable"})
                continue
            reset_read_health()
            ans = find_answer(session, meta)
            if ans:
                verdict, reason = "ANSWERED", None
            elif READ_HEALTH["tweetdetail_fail"] and READ_HEALTH["search_fail"]:
                # Both oracles failed -> we do NOT know. Never call that OPEN:
                # an "OPEN" verdict is what makes an agent post a reply.
                verdict, reason = "unknown", "reads failed (retry later)"
            else:
                verdict, reason = "OPEN", None
            rec = {"id": tid, "verdict": verdict,
                   "author": meta.get("author"), "at": meta.get("created_at"),
                   "answered_by": ans}
            if reason:
                rec["reason"] = reason
            if not ans and tid in api_targets:
                rec["devapi_direct_reply"] = True
            checks.append(rec)
            time.sleep(1)
        print(json.dumps({"status": "ok", "checks": checks}, indent=1))
        return 0

    try:
        fresh, fresh_raw = fetch("All", args.count)          # primary: stays fresh
    except Exception as e:
        print(f"MENTIONS_SOURCE_ERROR: {e}")
        return 1
    try:
        secondary, secondary_raw = fetch("Mentions", args.count)  # secondary: often frozen
    except Exception:
        secondary, secondary_raw = [], {}

    handles = author_handles(fresh_raw)
    handles.update(author_handles(secondary_raw))

    pool = {t["id"]: t for t in mentions_of_self(fresh)}
    for t in mentions_of_self(secondary):
        pool.setdefault(t["id"], t)

    # Third source: the dev-API mentions endpoint, independent of the
    # notification feed. Additive only -- never replaces the timelines.
    try:
        devapi = fetch_devapi()
    except Exception:
        devapi = []
    for t in devapi:
        pool.setdefault(str(t["id"]), t)

    # Fourth source: SearchTimeline `to:SELF`, independent of the notification
    # feed. Additive only -- never replaces the timelines.
    try:
        search_items, search_raw = fetch_search_mentions(args.count)
    except Exception:
        search_items, search_raw = [], {}
    handles.update(author_handles(search_raw))
    for t in search_items:
        pool.setdefault(str(t["id"]), t)

    # Fifth source: replies to our own posts, read from each post's thread.
    # Additive only -- never replaces the timelines.
    try:
        sweep_items, sweep_raw = fetch_own_reply_sweep()
    except Exception:
        sweep_items, sweep_raw = [], []
    for raw in sweep_raw:
        handles.update(author_handles(raw))
    for t in sweep_items:
        pool.setdefault(str(t["id"]), t)

    # Own-alt mentions are dropped here, after every source has been merged,
    # so no path (notifications, dev-API, search, own-post sweep) can leak them
    # into the new/unanswered report and get an auto-reply aimed at ourselves.
    # Owner (@d0xb00m) tags sort FIRST regardless of age -- the human operator
    # outranks every other mention. Then newest-first as before.
    got = [t for t in sorted(
               pool.values(),
               key=lambda t: (1 if str(t.get("author_id")) == OWNER_ID else 0, ts(t)),
               reverse=True)
           if str(t.get("author_id")) not in ALT_IDS]
    unresolved = {str(t.get("author_id")) for t in got
                  if str(t.get("author_id")) not in handles}
    if unresolved:
        try:
            handles.update(resolve_handles(unresolved))
        except Exception:
            pass
    for t in got:
        t["author"] = handles.get(str(t.get("author_id")), t.get("author_id"))

    # Freshness must reflect the NEWEST mention from ANY author. `got` is
    # owner-first sorted for output (owner tags rank first regardless of
    # age), so got[0] is merely the newest @d0xb00m tag -- using it here
    # made every quiet stretch where the owner had not tagged us in >3h
    # report STALE even while newer human mentions sat in the pool
    # (observed 2026-11-01: got[0] owner tag 16.8h vs real newest 7.9h).
    newest_age_h = ((time.time() - max((ts(t) for t in got), default=0.0))
                    / 3600.0 if got else 999.0)

    if args.source_health:
        try:
            own_age = own_newest_age_h()
        except Exception as e:
            print(json.dumps({"verdict": "UNKNOWN", "error": str(e)}, indent=1))
            return 2
        gap = newest_age_h - own_age
        # Heuristic only: a post with zero engagement never enters the
        # notification timeline, so a positive gap is a hint, not proof.
        # Ground truth: ask the dev-API mentions endpoint (different service,
        # different window) for its newest reply-to-self.
        try:
            _dv = fetch_devapi()
            dv_age = ((time.time() - ts(max(_dv, key=ts))) / 3600.0
                      if _dv else None)
        except Exception:
            dv_age = None
        if dv_age is not None:
            # Ground truth beats the heuristic: if the dev-API endpoint knows
            # nothing newer than the feed, the feed is tracking -- a quiet
            # timeline is just a quiet timeline.
            verdict = ("FEED_LAGS" if dv_age + 0.5 < newest_age_h
                       else "FEED_TRACKS")
        else:
            verdict = ("FEED_LAGS_SUSPECT" if gap > STALE_H else "FEED_TRACKS")
        print(json.dumps({
            "notifications_newest_age_h": round(newest_age_h, 2),
            "own_profile_newest_age_h": round(own_age, 2),
            "devapi_newest_age_h": (None if dv_age is None else round(dv_age, 2)),
            "gap_h": round(gap, 2),
            "verdict": verdict,
            "note": ("notification feed is behind an independent endpoint -> "
                     "cross-check search/TweetDetail before trusting a SILENT"
                     if verdict == "FEED_LAGS" else
                     "own activity is newer than the feed but the dev-API "
                     "ground-truth leg is unavailable (credits/402) -> "
                     "cross-check search/TweetDetail before trusting a SILENT"
                     if verdict == "FEED_LAGS_SUSPECT" else
                     "notification feed age is consistent with own activity"),
        }, indent=1))
        return 0

    if args.self_test:
        staleness = "STALE" if newest_age_h > STALE_H else "FRESH"
        # 2026-11-01: an absolute age > STALE_H is NOT a lag. The probe below
        # answers the only question that matters -- does an independent endpoint
        # know about a mention the feed has not shown? Exit 2 is reserved for
        # that (or a dead probe); a quiet feed returns 0 with verdict QUIET so a
        # monitor never files a bogus "source lagging" report on a quiet night.
        # STALE_H is an absolute threshold, so it fires every quiet night
        # (auto-posts stop 00:30Z). Add a *relative* verdict: is the feed far
        # behind our own newest post? Extra SSR read, no dev-API credits.
        rel = {}
        try:
            own_age = own_newest_age_h()
            srch_age, srch_id = search_newest_mention_age_h()
            # If an independent endpoint knows about a reply newer than
            # anything the feed showed, the feed is genuinely lagging.
            lags = srch_age + 0.5 < newest_age_h
            rel = {
                "own_profile_newest_age_h": round(own_age, 2),
                "own_profile_gap_h": round(newest_age_h - own_age, 2),
                "search_newest_age_h": round(srch_age, 2),
                "search_newest_id": srch_id,
                "relative_verdict": ("FEED_LAGS" if lags else
                                     "QUIET_OK" if staleness == "STALE" else
                                     "FRESH"),
            }
        except Exception as e:
            rel = {"relative_verdict": "UNKNOWN", "relative_error": str(e)}
        relv = rel.get("relative_verdict")
        if staleness == "FRESH":
            verdict_out, code = "FRESH", 0
        elif relv == "QUIET_OK":
            verdict_out, code = "QUIET", 0     # quiet feed, probe agrees
        else:
            verdict_out, code = "STALE", 2     # probe proven lag, or probe dead
        print(json.dumps({
            "all_timeline_items": len(fresh),
            "mentions_timeline_items": len(secondary),
            "self_mentions_found": len(got),
            "newest_mention_age_h": round(newest_age_h, 2),
            "verdict": verdict_out,
            "stale_absolute": staleness == "STALE",
            **rel,
            "newest": [{"id": t["id"], "at": t.get("created_at"),
                        "text": (t.get("text") or "")[:80]} for t in got[:3]],
        }, indent=1))
        return code

    state = load_state()
    seen = set(state.get("seen") or [])

    if args.bootstrap:
        state["seen"] = list(seen | {t["id"] for t in got})
        state["last_run"] = datetime.now(timezone.utc).isoformat()
        save_state(state)
        return 0

    new = got if args.all else [t for t in got if t["id"] not in seen]
    new = [t for t in new if t["id"] not in seen or args.all]

    convs = conversation_ids(fresh_raw)
    convs.update(conversation_ids(secondary_raw))
    for raw in sweep_raw:
        convs.update(conversation_ids(raw))
    for t in got:
        # devapi items carry their own conversation_id; never clobber it with
        # the None the timeline payload maps give for ids they never saw.
        t["conversation_id"] = convs.get(t["id"]) or t.get("conversation_id")

    try:
        replied = own_reply_targets()
    except Exception:
        replied = None  # unknown -> report nothing as "open"
    # Union in the complete dev-API reply map. `replied[0]` is the direct
    # parent-id set, which both open_mentions() and the `new` additive filter
    # read; completing it is what stops an already-answered mention from being
    # re-reported as an open loop when the capped cookie search misses the reply.
    if replied is not None:
        _api_answered = own_reply_targets_api()
        if _api_answered:
            replied = (replied[0] | _api_answered, replied[1])
    open_loops = open_mentions(got, replied)
    open_loops = _apply_open_ignore(open_loops)

    # Devapi-surfaced mentions are new to the seen-state by definition, so
    # without this they would be reported as "new" on every run and replied to
    # twice. Drop the ones we already answered: first by direct reply id, then
    # by one thread read (bounded: devapi candidates only).
    def _additive(t):
        # surfaced by a source other than the notification feed (devapi/search)
        return bool(t.get("_devapi") or t.get("_search")
                    or t.get("_sweep"))

    if new and replied is not None:
        answered_ids, _pairs = replied
        cand = [t for t in new if _additive(t)]
        if cand:
            new = [t for t in new
                   if not (_additive(t) and str(t["id"]) in answered_ids)]
            cand = [t for t in new if _additive(t)]
            if cand:
                try:
                    _devxs = xcli.XSession(cookies=json.load(
                        open("/opt/data/.secrets/x-cookies.json")))
                except Exception:
                    _devxs = None
                if _devxs is not None:
                    new = [t for t in new
                           if not (_additive(t)
                                   and answered_in_thread(_devxs, t))]

    # The seen-state answers "did we surface this", own_reply_targets answers
    # "did we reply to something in our newest ~20 posts". Neither is the real
    # question, so confirm each candidate inside its own thread before calling
    # it an open loop.
    if open_loops and replied is not None:
        try:
            verify_xs = xcli.XSession(cookies=json.load(
                open("/opt/data/.secrets/x-cookies.json")))
        except Exception:
            verify_xs = None
        if verify_xs is not None:
            # Verify EVERY candidate. The old head[:8]/tail split silently
            # cancelled the check for the 9th+ mention, so an already-answered
            # older mention was re-reported as an open loop forever
            # (observed 2026-09-14: @_Niss0 answered 13h earlier, still
            # listed). One TweetDetail read per candidate, no dev-API credits.
            open_loops = [t for t in open_loops
                          if not answered_in_thread(verify_xs, t)]

    # STALE_H is an absolute threshold, so it fires on every quiet night
    # (auto-posts stop 00:30Z). An independent endpoint (SearchTimeline
    # `to:D0xedDevi0`) is asked for the newest reply-to-self: only label the
    # source stale when that probe knows about something newer than the feed.
    stale_abs = newest_age_h > STALE_H
    try:
        search_age, _search_id = search_newest_mention_age_h()
    except Exception:
        search_age = None
    feed_lags = search_age is not None and search_age + 0.5 < newest_age_h
    stale_flag = bool(stale_abs and (feed_lags or search_age is None))

    flagged, spam = [], []
    for t in new:
        (spam if is_spam(t.get("text"), t.get("author_id")) else flagged).append(t)

    # persist what we surfaced (spam too -- never re-report it)
    # --no-mark lets a read-only consumer (the 10-min reply-listener, which keeps
    # its own state) read the feed WITHOUT consuming the seen-state out from
    # under the hourly auto-replier. Two consumers sharing one seen-state meant
    # the listener marked every mention seen first and the replier's --json came
    # back empty, so nothing was ever answered (owner's own tags included).
    if not args.no_mark:
        state["seen"] = list(seen | {t["id"] for t in got})
        state["last_run"] = datetime.now(timezone.utc).isoformat()
        state["newest_age_h"] = round(newest_age_h, 2)
        save_state(state)

    if args.json:
        print(json.dumps({
            "status": "ok",
            "source": ("NotificationsTimeline(All)+Mentions+devAPI(mentions)"
                       "+SearchTimeline(to:self)+TweetDetail(own posts)"),
            "search_source_items": len(search_items),
            "devapi_source_items": len(devapi),
            "sweep_source_items": len(sweep_items),
            "stale": stale_flag,
            "stale_absolute": stale_abs,
            "search_newest_mention_age_h": (None if search_age is None
                                            else round(search_age, 2)),
            "newest_mention_age_h": round(newest_age_h, 2),
            "new_count": len(flagged),
            "new": [{"id": t["id"], "author": t.get("author"),
                     "author_id": t.get("author_id"), "at": t.get("created_at"),
                     "text": t.get("text")} for t in flagged],
            "skipped_spam": [{"id": t["id"], "text": (t.get("text") or "")[:120]}
                             for t in spam],
            "replied_tracking": "unavailable" if replied is None else "ok",
            "unanswered_count": len(open_loops),
            "unanswered": [{"id": t["id"], "author": t.get("author"),
                            "at": t.get("created_at"),
                            "text": (t.get("text") or "")[:200]}
                           for t in open_loops[:10]],
        }, indent=1))
        return 0

    if not flagged and not open_loops:
        return 0  # silent idle (watchdog pattern)

    if open_loops and not flagged:
        print(f"no new mentions; {len(open_loops)} mention(s) still unanswered "
              f"in the last {UNANSWERED_H:.0f}h\n")
        for t in open_loops:
            print(f"@{t.get('author')} · {t.get('created_at')} · "
                  f"https://x.com/i/status/{t['id']}\n"
                  f"  {(t.get('text') or '').strip()[:200]}\n")
        return 0

    if newest_age_h > STALE_H:
        print(f"⚠️ mention source may be stale: newest is {newest_age_h:.1f}h old\n")

    lines = []
    for t in flagged:
        tsx = (t.get("created_at") or "")[4:16]
        lines.append(f"🔔 @{t.get('author')} ({tsx} UTC)\n"
                     f"{(t.get('text') or '')[:280]}\n"
                     f"https://x.com/i/status/{t['id']}\n")
    print("\n".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
