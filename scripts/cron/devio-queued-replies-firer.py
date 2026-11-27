#!/usr/bin/env python3
"""Drain the Devio mention-reply queue via xcli on dev-vps.

Queue format (one reply per line):  <target_tweet_id>|<reply_id>|<text>
  reply_id empty  -> not yet fired (candidate)
  reply_id set    -> already fired (kept for audit, never re-fired)

Behaviour (see d0xeddev-social-engine skill, "Queued Reply Auto-Fire"):
  * X write errors 344 (daily limit) / 226 (automation cooldown) -> KEEP the entry,
    stay SILENT (exit 0) so the retry cron never alerts on a known throttle.
  * 187 (duplicate) -> the reply already landed; mark the line fired, don't re-post.
  * success -> mark fired with the new id, verify with a read-back (screen_name must
    be D0xedDevi0), print POSTED <target>-><reply_id>.
  * ignore-list hit -> drop the line (stale draft for a mention we later triaged as
    junk must never fire). Fails OPEN if the ignore file is unreadable.
  * already answered by us in-thread (the direct replier posted while a draft
    stayed armed) -> mark the line fired with the real reply id, never
    double-reply. Pre-check via the x-mentions-complete.py oracle; fails OPEN.
  * >280 utf-16 units -> TOO_LONG, keep (xcli would thread it, this queue is for
    single-node replies).
Every pass appends to <replies_dir>/firer.log.
"""
import json
import os
import re
import shlex
import subprocess
import sys

REPLIES_DIR = os.environ.get("REPLIES_DIR", "/opt/data/.hermes/queued-replies")
QUEUE = os.path.join(REPLIES_DIR, "queue.txt")
LOG = os.path.join(REPLIES_DIR, "firer.log")
SSH_HOST = os.environ.get("FIRER_SSH_HOST", "dev-vps")
SSH_CFG = os.environ.get("FIRER_SSH_CONFIG", "/opt/data/.ssh/config")
REMOTE_XCLI = "/opt/data/bin/xcli"
REMOTE_ENV = "HOME=/opt/data XCLI_COOKIES=/opt/data/.secrets/x-cookies.json"
IGNORE_CANDIDATES = [
    "/opt/data/D0XEDDEV-private/mentions-open-ignore.json",
    "/opt/data/D0XEDDEV/mentions-open-ignore.json",
]
SELF_HANDLE = "D0xedDevi0"
QUOTA_CODES = {"344", "226"}


def log(msg):
    with open(LOG, "a") as fh:
        fh.write(msg.rstrip("\n") + "\n")


def ssh(remote_cmd, timeout=240):
    cmd = ["ssh", "-F", SSH_CFG, "-o", "BatchMode=yes",
           "-o", "StrictHostKeyChecking=no", "-o", "LogLevel=ERROR", SSH_HOST, remote_cmd]
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return p.returncode, p.stdout or "", p.stderr or ""
    except subprocess.TimeoutExpired:
        return 124, "", "ssh timeout"


def xcli(*args, timeout=240):
    remote = REMOTE_ENV + " " + " ".join(shlex.quote(a) for a in (REMOTE_XCLI,) + args)
    return ssh(remote, timeout=timeout)


def ignored_ids():
    for path in IGNORE_CANDIDATES:
        try:
            with open(path) as fh:
                return set(json.load(fh).get("ids") or [])
        except Exception:
            continue
    return set()  # fail open


def parse(stdout):
    """-> (kind, value): ('ok', reply_id) | ('quota', code) | ('dup', '187') | ('err', reason)

    Parses the JSON structurally. A regex for '"rest_id"' is NOT safe: error and
    success payloads both embed USER objects whose rest_id is a user id (observed
    2026-11-22: the firer "posted" the owner's user id 1902021591959207936 because
    a D0xedDevi0 automated-label mention_result carried it). Only the created
    tweet's own id counts.
    """
    try:
        body = json.loads(stdout or "")
    except Exception:
        return ("err", "unparseable")
    outer = body.get("data") if isinstance(body.get("data"), dict) else {}
    inner = outer.get("data") if isinstance(outer.get("data"), dict) else {}
    ct = inner.get("create_tweet")
    if isinstance(ct, dict):
        res = (ct.get("tweet_results") or {}).get("result") or {}
        rid = ((res.get("legacy") or {}).get("id_str")
               or (res.get("edit_control") or {}).get("edit_tweet_ids", [None])[0]
               or res.get("rest_id"))
        if rid:
            return ("ok", str(rid))
        return ("err", "created-no-id")
    errs = (inner.get("errors") or outer.get("errors") or body.get("errors") or [])
    code = str((errs[0] or {}).get("code")) if errs and isinstance(errs[0], dict) else None
    if code in QUOTA_CODES:
        return ("quota", code)
    if code == "187":
        return ("dup", "187")
    if code:
        return ("err", code)
    if "no tweet id returned" in (stdout or ""):
        return ("err", "no-tweet-id")
    return ("err", "no-id")


def verify(reply_id):
    """Read the reply back and confirm it exists AND is authored by us."""
    rc, out, _ = xcli("read", reply_id, timeout=180)
    try:
        r = json.loads(out)["data"]["data"]["tweetResult"]["result"]
        return r["core"]["user_results"]["result"]["core"]["screen_name"] == SELF_HANDLE
    except Exception:
        return False


def already_answered(tid):
    """Return OUR reply id if the mention thread already has a reply from us.

    Reuses the replier's oracle (x-mentions-complete.py --check), the only reliable
    in-thread "did we answer?" test. Fail-OPEN: any read hiccup, unparseable output,
    or an "unknown" verdict returns None so the entry fires exactly as before.
    Guards the case where the replier posts a reply directly while the queue still
    holds an armed draft for the same mention (would otherwise double-reply).
    """
    remote = ("cd /opt/data && python3 /opt/data/scripts/x-mentions-complete.py "
              "--check " + shlex.quote(tid))
    rc, out, _ = ssh(remote, timeout=180)
    if not out:
        return None
    try:
        body = json.loads(out[out.index("{"):out.rindex("}") + 1])
    except Exception:
        return None
    for chk in (body.get("checks") or []):
        if str(chk.get("id")) == str(tid) and chk.get("verdict") == "ANSWERED":
            return str(chk.get("answered_by") or "answered")
    return None


def main():
    if not os.path.exists(QUEUE):
        print("NO_QUEUE")
        return 0
    lines = [l for l in open(QUEUE).read().splitlines() if l.strip()]
    if not lines:
        print("QUEUE_EMPTY")
        return 0
    ign = ignored_ids()
    fired, keep, events = [], [], []
    for line in lines:
        parts = line.split("|", 2)
        if len(parts) < 3:
            keep.append(line)
            continue
        tid, rid, text = parts[0].strip(), parts[1].strip(), parts[2]
        if rid:  # already fired; keep verbatim
            fired.append(line)
            continue
        if tid in ign:
            events.append("DROPPED_IGNORED target=%s" % tid)
            continue
        answered_by = already_answered(tid)
        if answered_by:
            events.append("DEFUSED_ALREADY_ANSWERED target=%s by=%s" % (tid, answered_by))
            fired.append("%s|%s|%s" % (tid, answered_by, text))
            continue
        if len(text.encode("utf-16-le")) // 2 > 280:
            events.append("TOO_LONG target=%s" % tid)
            keep.append(line)
            continue
        rc, out, err = xcli("reply", tid, text)
        kind, val = parse(out)
        if kind == "ok" and verify(val):
            events.append("POSTED %s->%s" % (tid, val))
            fired.append("%s|%s|%s" % (tid, val, text))
        elif kind == "ok":
            events.append("POSTED_UNVERIFIED %s->%s" % (tid, val))
            fired.append("%s|%s|%s" % (tid, val, text))
        elif kind == "dup":
            events.append("DUPLICATE_187 target=%s (already landed; left unfired for audit)" % tid)
            keep.append(line)
        elif kind == "quota":
            log("quota code=%s target=%s (kept, silent retry)" % (val, tid))
            keep.append(line)
        else:
            events.append("BLOCKED target=%s err=%s" % (tid, val))
            keep.append(line)
    with open(QUEUE + ".tmp", "w") as fh:
        fh.write("\n".join(fired + keep) + ("\n" if (fired or keep) else ""))
    os.replace(QUEUE + ".tmp", QUEUE)
    for e in events:
        log(e)
        print(e)
    return 0


if __name__ == "__main__":
    sys.exit(main())
