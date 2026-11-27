#!/usr/bin/env python3
"""Deterministic 7-day spend report for the cron fleet.

Emits the measured numbers (platform split, per-job cron ranking, subagent spend,
monitor-gate coverage, not-ok jobs) so the weekly cost-summary agent interprets
real data instead of re-deriving it with CLI calls. Read-only against state.db
and cron/jobs.json.

Install on the scheduler host at /opt/data/scripts/cron-spend-report.py and
attach to the weekly cost job as its `script` (pre-run data collection).
"""
import collections
import json
import os
import sqlite3
import time

DAYS = int(os.environ.get("SPEND_DAYS", "7"))
DB = "/opt/data/state.db"
JOBS = "/opt/data/cron/jobs.json"


def money(x):
    return "$%.2f" % (x or 0.0)


def main():
    cut = time.time() - DAYS * 86400
    c = sqlite3.connect("file:%s?mode=ro" % DB, uri=True)
    plat = collections.defaultdict(lambda: [0, 0, 0.0])
    for src, i, o, cost in c.execute(
        "select source, coalesce(input_tokens,0), coalesce(output_tokens,0), "
        "coalesce(estimated_cost_usd,0) from sessions where started_at > ?", (cut,)):
        p = plat[src or "?"]
        p[0] += 1
        p[1] += i + o
        p[2] += cost
    print("=== SPEND BY PLATFORM (last %dd) ===" % DAYS)
    total = 0.0
    for src, (n, tok, cost) in sorted(plat.items(), key=lambda kv: -kv[1][2]):
        total += cost
        print("%-10s runs=%-6d tokens=%-9.1fM cost=%s" % (src, n, tok / 1e6, money(cost)))
    print("tracked total: %s (sessions without pricing are excluded)" % money(total))

    cron = collections.defaultdict(lambda: [0, 0, 0.0])
    zero = 0
    for title, i, o, cost in c.execute(
        "select title, coalesce(input_tokens,0), coalesce(output_tokens,0), "
        "coalesce(estimated_cost_usd,0) from sessions where source='cron' and started_at > ?", (cut,)):
        if (i or 0) + (o or 0) == 0:
            zero += 1
        a = cron[str(title).split(" · ")[0]]
        a[0] += 1
        a[1] += (i or 0) + (o or 0)
        a[2] += cost
    runs = sum(v[0] for v in cron.values())
    print("\n=== CRON LANES, RANKED (top 12 of %d lanes, %d runs) ===" % (len(cron), runs))
    print("gated/idle ticks (0 tokens): %d of %d = %.0f%%" % (zero, runs, 100.0 * zero / runs if runs else 0))
    for name, (n, tok, cost) in sorted(cron.items(), key=lambda kv: -kv[1][2])[:12]:
        print("%-46s runs=%-5d tokens=%-8.1fM %s" % (name[:46], n, tok / 1e6, money(cost)))

    subagent = [(r[0], r[1], r[2]) for r in c.execute(
        "select model, count(*), coalesce(sum(estimated_cost_usd),0) from sessions "
        "where source='subagent' and started_at > ? group by model", (cut,))]
    print("\n=== SUBAGENTS (delegation.model) ===")
    for model, n, cost in subagent:
        print("%-34s runs=%-4d %s" % (str(model), n, money(cost)))

    try:
        jobs = json.load(open(JOBS))["jobs"]
    except (OSError, ValueError):
        print("\n(jobs.json unreadable)")
        return
    en = [j for j in jobs if j.get("enabled")]
    agent = [j for j in en if not j.get("no_agent")]
    gated = [j for j in agent if j.get("monitor_script")]
    print("\n=== GATE COVERAGE ===")
    print("jobs total=%d enabled=%d script/no_agent=%d agent=%d monitor-gated=%d un-gated agent=%d"
          % (len(jobs), len(en), len(en) - len(agent), len(agent), len(gated), len(agent) - len(gated)))
    if gated:
        print("gated: " + ", ".join("%s (%s)" % (j["name"][:34], j["monitor_script"]) for j in gated))
    failing = [j for j in en if (j.get("last_status") or "ok") not in ("ok", "no_change")]
    if failing:
        print("not-ok enabled jobs: " + ", ".join("%s=%s" % (j["name"][:30], j.get("last_status")) for j in failing))


if __name__ == "__main__":
    main()
