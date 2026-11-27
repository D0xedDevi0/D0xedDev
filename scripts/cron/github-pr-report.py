#!/usr/bin/env python3
"""Deterministic GitHub state dump for the D0xedDev PR lane (cron pre-run `script`).

Prints open PRs against main with check status, PRs merged/closed in the last 2h,
and the newest workflow runs — everything the monitor job's prompt asks for, so
the agent formats and judges instead of spending ~35 tool calls re-discovering
the same API. Read-only; never prints the token.

Install on the scheduler host at /opt/data/scripts/github-pr-report.py and attach
as the job's `script` alongside `monitor=github-pr-gate.py`.
"""
import json
import os
import time
import urllib.error
import urllib.request

REPO = "D0xedDevi0/D0XEDDEV-private"
ENV = "/opt/data/.secrets/github-d0xeddev.env"


def token():
    for line in open(ENV, errors="replace"):
        line = line.strip()
        if line.startswith("GITHUB_TOKEN="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    return os.environ.get("GITHUB_TOKEN", "")


def get(path, tok):
    req = urllib.request.Request(
        "https://api.github.com" + path,
        headers={"Authorization": "token " + tok, "Accept": "application/vnd.github+json",
                 "User-Agent": "hermes-cron-report"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read())


def age(ts):
    if not ts:
        return "?"
    try:
        when = time.mktime(time.strptime(ts, "%Y-%m-%dT%H:%M:%SZ"))
    except ValueError:
        return "?"
    return "%.1fh" % ((time.time() - when) / 3600.0)


def main():
    tok = token()
    if not tok:
        print("GITHUB REPORT UNAVAILABLE: no token")
        return
    try:
        prs = get("/repos/%s/pulls?state=open&base=main&per_page=100" % REPO, tok) or []
        closed = get("/repos/%s/pulls?state=closed&sort=updated&direction=desc&per_page=15" % REPO, tok) or []
        runs = get("/repos/%s/actions/runs?per_page=5" % REPO, tok) or {}
    except (urllib.error.URLError, ValueError, OSError) as exc:
        print("GITHUB REPORT UNAVAILABLE: %s" % type(exc).__name__)
        return

    print("REPO %s | open PRs to main: %d" % (REPO, len(prs)))
    for p in prs:
        try:
            cr = get("/repos/%s/commits/%s/check-runs" % (REPO, p["head"]["sha"]), tok) or {}
            states = [c.get("conclusion") or c.get("status") for c in (cr.get("check_runs") or [])]
            checks = ",".join(sorted(set(states))) or "none"
        except (urllib.error.URLError, ValueError, OSError):
            checks = "unreadable"
        print("  #%s %s | by %s | open %s | %s | checks=%s | %s"
              % (p["number"], p["title"][:70], (p.get("user") or {}).get("login", "?"),
                 age(p.get("created_at")), "DRAFT" if p.get("draft") else "ready",
                 checks, p.get("html_url")))
        if p.get("requested_reviewers"):
            print("    reviewers requested: " + ",".join(r.get("login", "?") for r in p["requested_reviewers"]))

    hits = []
    for p in closed:
        stamp = p.get("merged_at") or p.get("closed_at") or ""
        rel = age(stamp)
        if rel != "?" and float(rel[:-1]) <= 2.0:
            hits.append(p)
    print("\nmerged/closed in last 2h: %d" % len(hits))
    for p in hits:
        print("  #%s %s | %s | %s" % (p["number"], p["title"][:60],
                                      "MERGED" if p.get("merged_at") else "closed", p.get("html_url")))

    print("\nrecent workflow runs:")
    for run in (runs.get("workflow_runs") or [])[:3]:
        print("  %s | %s | %s | %s" % (run.get("name", "?")[:34], run.get("status"),
                                       run.get("conclusion"), run.get("html_url")))


if __name__ == "__main__":
    main()
