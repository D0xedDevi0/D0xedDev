#!/usr/bin/env python3
"""Non-consuming change detector for the D0xedDev GitHub PR lane (cron `monitor`).

Fingerprints open PRs against main plus the newest Actions run, so the agent only
wakes when GitHub state actually moved. Read-only: two API calls, no writes, no
mutations. Never prints the token.

Install: copy to /opt/data/scripts/ (chmod 0755) on the scheduler host, then set
it as the job's `monitor` script. Verified 2026-11-27 on "D0xedDev GitHub PR
Monitor" (80 runs / $0.56 per 7 days; the job's prompt only asks it to say
"nothing changed" on quiet ticks, which is exactly what a gate removes).
"""
import hashlib
import json
import os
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
                 "User-Agent": "hermes-cron-monitor"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read())


def main():
    tok = token()
    if not tok:
        print("SOURCE=ERROR no-token")
        return
    try:
        prs = get("/repos/%s/pulls?state=open&base=main&per_page=100" % REPO, tok)
        runs = get("/repos/%s/actions/runs?per_page=1" % REPO, tok)
    except (urllib.error.URLError, ValueError, OSError):
        print("SOURCE=ERROR api")
        return
    sig = sorted("%s:%s:%s" % (p.get("number"), p.get("draft"), p.get("updated_at"))
                 for p in (prs or []))
    digest = hashlib.sha256("|".join(sig).encode()).hexdigest()[:16]
    run = ((runs or {}).get("workflow_runs") or [{}])[0]
    print("PRS=%d HASH=%s RUN=%s:%s:%s" % (
        len(sig), digest, run.get("id", "-"), run.get("status", "-"), run.get("conclusion", "-")))


if __name__ == "__main__":
    main()
