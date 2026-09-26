#!/usr/bin/env python3
"""Compact xurl output: print id | created_at | @user | text (trimmed)."""
import json, subprocess, sys, os

def run(args):
    env = dict(os.environ, HOME="/opt/data")
    p = subprocess.run(["xurl"] + args, capture_output=True, text=True, env=env, timeout=120)
    return p.stdout

def compact(raw, tlen=260):
    try:
        j = json.loads(raw)
    except Exception:
        return "PARSE_FAIL: " + raw[:300]
    if "errors" in j:
        return "ERR: " + json.dumps(j)[:400]
    data = j.get("data")
    if data is None:
        return "NODATA: " + json.dumps(j)[:300]
    if isinstance(data, dict):
        data = [data]
    users = {}
    for u in (j.get("includes", {}) or {}).get("users", []) or []:
        users[u["id"]] = u.get("username", "?")
    out = []
    for t in data:
        if not isinstance(t, dict):
            out.append(str(t)[:200]); continue
        txt = (t.get("text") or t.get("name") or t.get("username") or "").replace("\n", " ⏎ ")
        au = users.get(t.get("author_id"), t.get("author_id", ""))
        pm = t.get("public_metrics") or {}
        m = f" L{pm.get('like_count','')} RT{pm.get('retweet_count','')}" if pm else ""
        out.append(f"{t.get('id')} | {t.get('created_at','')} | @{au} |{m} {txt[:tlen]}")
    return "\n".join(out)

if __name__ == "__main__":
    print(compact(run(sys.argv[1:])))
