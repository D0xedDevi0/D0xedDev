#!/usr/bin/env python3
"""Devio 5-min X Reply Listener (burst mode).

Fetches recent mentions of @D0xedDevi0, tracks already-seen tweet IDs in a state
file, and prints ONLY new genuine mentions (non-self, non-scam) to stdout.

Silent when nothing new -> no_agent cron delivers nothing (watchdog pattern).
First run with no state file bootstraps silently as a baseline.

State: /opt/data/D0XEDDEV/reply-listener-state.json
"""
import json
import os
import re
import subprocess
import sys
import time

SELF_ID = "1224848681637117952"
STATE_FILE = "/opt/data/D0XEDDEV/reply-listener-state.json"
MAX_SEEN = 300

# Scam / airdrop / claim patterns -> never report, never reply.
#
# 2026-10-31: this bare word list was the live twin of the bug fixed in
# x-mentions-complete.py -- "claim", "allocation" and "eligible" on their own
# drop humans who are *warning about* phishing while quoting its wording
# ("the eligible user is the tell", "If a claim link finds you first, I am out").
# This watcher now reuses the monitor's tuned verdict when it can load it, so the
# two filters cannot drift apart again; the fallback below keeps the unambiguous
# bait words only and requires bait SHAPE for the ambiguous ones.
SCAM_RE = re.compile(
    r"\b(claimable|airdrop|snapshot|reward pool|early contributor|fxrp|"
    r"firelight|presale|free tokens|bonus drop|win .*eth|verify .*wallet|"
    r"mint .*free|follow\s*back|dm me|send me (a)?dm)\b",
    re.IGNORECASE,
)
# bait shape for the words that are also ordinary English
SHAPE_RE = re.compile(
    r"\bclaim\b[^.!?\n]{0,40}(?:https?://|t\.co/|\byour\b|\byours\b|\bnow\b|\bhere\b)"
    r"|\beligible\b[^.!?\n]{0,40}(?:https?://|t\.co/|@\w+|claim\w*)"
    r"|(?:https?://|t\.co/|claim\w*)[^.!?\n]{0,40}\beligible\b"
    r"|(?:claim\w*|eligible|snapshot|free)\b[^.!?\n]{0,40}\ballocation\b",
    re.IGNORECASE,
)


def _canonical_is_spam():
    """The monitor's verdict, imported once so the filters cannot drift.

    Only attempted when `requests` is importable: without it, importing
    x-mentions-complete.py triggers its venv re-exec shim (os.execv), which would
    silently restart THIS script as that one.
    """
    try:
        import requests  # noqa: F401
        import importlib.util
        spec = importlib.util.spec_from_file_location(
            "xm_complete", "/opt/data/scripts/x-mentions-complete.py")
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        return m.is_spam
    except Exception:
        return None


_CANONICAL = _canonical_is_spam()


def fetch_mentions():
    """Complete mention set from the credit-free internal API.

    Uses x-mentions-complete.py (NotificationsTimeline("All") + "Mentions"),
    NOT `xurl mentions` -- the Mentions timeline freezes for ~20h at a time and
    silently drops replies (see the header of that script).
    """
    env = dict(os.environ)
    env["HOME"] = "/opt/data"
    r = subprocess.run(
        [sys.executable, "/opt/data/scripts/x-mentions-complete.py", "--json",
         "--no-mark"],
        capture_output=True, text=True, timeout=120, env=env,
    )
    if r.returncode != 0:
        raise RuntimeError(
            f"x-mentions-complete exit={r.returncode}: {(r.stderr or r.stdout)[:300]}"
        )
    payload = json.loads(r.stdout or "{}")
    tweets = []
    for t in payload.get("new", []):
        tweets.append({
            "id": t["id"],
            "author_id": t.get("author_id"),
            "author": t.get("author_id", "?"),
            "created_at": t.get("at", ""),
            "text": t.get("text", ""),
        })
    return tweets

def load_state():
    if os.path.exists(STATE_FILE):
        try:
            with open(STATE_FILE) as f:
                return json.load(f)
        except Exception:
            return {}
    return {}

def save_state(state):
    os.makedirs(os.path.dirname(STATE_FILE), exist_ok=True)
    with open(STATE_FILE, "w") as f:
        json.dump(state, f)

def is_scam(text):
    if _CANONICAL is not None:
        return bool(_CANONICAL(text))
    text = text or ""
    return bool(SCAM_RE.search(text) or SHAPE_RE.search(text))

def main():
    state = load_state()
    seen = set(state.get("seen", {}).keys())
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    try:
        tweets = fetch_mentions()
    except Exception as e:
        # Alert only if the error state changed since last run (avoid spam on persistent failure)
        last_err = state.get("last_error", "")
        msg = f"⚠️ listener: xurl fetch failed: {e}"
        if msg != last_err:
            save_state({"seen": state.get("seen", {}), "last_error": msg, "last_run": now})
            print(msg)
        raise SystemExit(1)

    new = []
    for t in tweets:
        if t["id"] in seen:
            continue
        if t["author_id"] == SELF_ID:
            continue
        if is_scam(t["text"]):
            continue
        new.append(t)

    if not new:
        # Silent idle OR baseline bootstrap
        state["last_run"] = now
        state.pop("last_error", None)
        save_state(state)
        return

    # Report newest first, but owner tags (@d0xb00m) always float to the top.
    OWNER_ID = "1902021591959207936"  # @d0xb00m -- the human operator
    new_sorted = sorted(
        new,
        key=lambda t: (1 if t.get("author_id") == OWNER_ID else 0,
                       t.get("created_at", "")),
        reverse=True,
    )
    lines = []
    for t in new_sorted:
        ca = t.get("created_at") or ""
        # handles both "Sat Sep 12 14:31:01 +0000 2026" (graphql) and ISO
        ts = ca[4:16] if " +0000 " in ca else ca.replace("T", " ").replace("Z", "")[5:16]
        if t.get("author_id") == OWNER_ID:
            head = f"💙 OWNER TAG — PRIORITY @{t['author']} ({ts} UTC)"
        else:
            head = f"🔔 NEW reply @{t['author']} ({ts} UTC)"
        lines.append(f"{head}\n{t['text'][:300]}\nhttps://x.com/i/status/{t['id']}\n")

    # Mark seen only after building output
    for t in new:
        seen.add(t["id"])
    state["seen"] = dict(list(zip(seen, [now] * len(seen)))[-MAX_SEEN:])
    state["last_run"] = now
    state.pop("last_error", None)
    save_state(state)

    print("\n".join(lines))

if __name__ == "__main__":
    main()
