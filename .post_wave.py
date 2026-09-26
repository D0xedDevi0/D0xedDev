#!/usr/bin/env python3
"""Post a wave file to X via xurl with retry + read-back verification.
Usage: post_wave.py FILE [--dry]"""
import json, os, subprocess, sys, time

HOME = "/opt/data"
ENV = dict(os.environ, HOME=HOME)


def xurl(args, timeout=180):
    return subprocess.run(["xurl"] + args, capture_output=True, text=True, env=ENV, timeout=timeout)


def find_id(raw):
    try:
        j = json.loads(raw)
    except Exception:
        return None
    d = j.get("data") or {}
    if isinstance(d, dict):
        if d.get("id"):
            return d["id"]
        ct = d.get("create_tweet")
        if ct:
            res = ((ct.get("tweet_results") or {}).get("result") or {})
            rid = (res.get("rest_id") or ((res.get("legacy") or {}).get("id_str")))
            if rid:
                return rid
    return None


def readback(tid):
    r = xurl([f"/2/tweets/{tid}?tweet.fields=created_at,note_tweet,public_metrics,entities&expansions=author_id"])
    try:
        j = json.loads(r.stdout)
    except Exception:
        return None, r.stdout[:300]
    d = j.get("data")
    if not d:
        return None, json.dumps(j)[:300]
    txt = ((d.get("note_tweet") or {}).get("text")) or d.get("text")
    mentions = [m["username"] for m in ((d.get("entities") or {}).get("mentions") or [])]
    return txt, {"mentions": mentions, "metrics": d.get("public_metrics"), "created_at": d.get("created_at")}


def main():
    path = sys.argv[1]
    dry = "--dry" in sys.argv
    text = open(path).read().rstrip("\n")
    print(f"[len] utf16={len(text.encode('utf-16-le')) // 2} chars={len(text)}")
    if dry:
        print(text)
        return
    tid = None
    for attempt in range(5):
        r = xurl(["post", text])
        tid = find_id(r.stdout)
        print(f"[attempt {attempt+1}] exit={r.returncode} id={tid} raw={r.stdout[:160]!r}")
        if tid:
            break
        time.sleep(35)
    if not tid:
        print("FAILED: no id after retries")
        return
    time.sleep(8)
    got, meta = readback(tid)
    if got is None:
        print(f"READBACK_FAIL {meta}")
        return
    ok = got.strip() == text.strip()
    print(f"[verify] id={tid} match={ok} utf16_back={len(got.encode('utf-16-le')) // 2}")
    if not ok:
        print("POSTED_TEXT:\n" + got)
    print("META", json.dumps(meta))
    print(f"ID={tid}")


if __name__ == "__main__":
    main()
