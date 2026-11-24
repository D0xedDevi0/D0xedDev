#!/bin/sh
# gateway-health-watchdog.sh — silent-when-healthy guard for the gateway's runtime.
#
# What it catches (each was a real, repeated failure on this box):
#   1. heartbeat snapshot going stale  → event loop wedged (state.db quick_check on boot,
#      cargo-culted restart loops).
#   2. a messaging platform stuck in retrying/fatal/error for a sustained window
#      (Discord websocket flaps under event-loop starvation).
#   3. state.db growing back into multi-GB territory, which is what makes (1) recur.
#   4. a platform whose inbound handling is dead while its snapshot still reads
#      "connected" (adapter gone from the registry, client still dispatching, so
#      every message is refused) - state cannot see it, so a bounded tail of the
#      gateway logs is scanned for hard, non-network signatures.
#
# Logs: /opt/data/logs/gateway.log + errors.log (override with GW_WATCHDOG_LOGS).
#
# Auto-heal is disabled: a platform error can be permanent (e.g. invalid Gmail
# credentials), and SIGTERM interrupts all active work without fixing that error.
# Report health changes; let the operator diagnose before scheduling a restart.
#
# State: /opt/data/cache/scratch/gw-health-watchdog.state (json)
# Exit 0 whenever it printed its own report; non-zero only if it died before speaking.

STATE=/opt/data/gateway_state.json
SCRATCH=/opt/data/cache/scratch
SSTATE=$SCRATCH/gw-health-watchdog.state
LOCK=$SCRATCH/gw-health-watchdog.lock
DB=/opt/data/state.db
RESTART=/opt/data/scripts/gw-restart.sh
GLOGS=${GW_WATCHDOG_LOGS:-/opt/data/logs/gateway.log:/opt/data/logs/errors.log}
GTAIL=${GW_WATCHDOG_TAIL_BYTES:-2000000}

mkdir -p "$SCRATCH"

# Single instance; a slow run must never stack.
exec 9>"$LOCK"
flock -n 9 2>/dev/null || exit 0

NOW=$(date -u +%s)

python3 - "$STATE" "$SSTATE" "$DB" "$NOW" "$RESTART" "$GLOGS" "$GTAIL" <<'PY'
import json, os, re, subprocess, sys, time

state_path, sstate_path, db_path, now_s, restart, gw_logs, tail_bytes = sys.argv[1:8]
now = int(now_s)

UNHEALTHY = {"retrying", "fatal", "error", "disconnected"}
STALE_AFTER = 180          # snapshot age that means the loop is not ticking
PLATFORM_GRACE = 1200      # 20 min continuously unhealthy before auto-heal
RESTART_COOLDOWN = 3600    # never more than one auto-restart per hour
DB_WARN_GB = 2.5

def load(path, default):
    try:
        with open(path) as fh:
            return json.load(fh)
    except Exception:
        return default

prev = load(sstate_path, {})
cur = {"platforms": {}, "restart_at": prev.get("restart_at", 0),
       "db_alerted": prev.get("db_alerted", False)}

lines = []
changed = False

# ── 1. heartbeat freshness ────────────────────────────────────────────────
snap = load(state_path, {})
age = None
try:
    from datetime import datetime, timezone
    ts = str(snap.get("updated_at") or "")
    if ts:
        age = (datetime.now(timezone.utc) - datetime.fromisoformat(ts.replace("Z", "+00:00"))).total_seconds()
except Exception:
    age = None

was_stale = bool(prev.get("stale"))
is_stale = age is not None and age > STALE_AFTER
if is_stale != was_stale:
    changed = True
    cur["stale"] = is_stale
    if is_stale:
        lines.append(f"🟦 Gateway heartbeat STALE: snapshot {int(age)}s old "
                     f"(loop may be blocked; pid {snap.get('writer_pid')}). Investigate before restarting.")
    else:
        lines.append(f"🟦 Gateway heartbeat healthy again (snapshot {int(age or 0)}s old).")
else:
    cur["stale"] = was_stale

# ── 2. platform health + conservative auto-heal ───────────────────────────
plats = (snap.get("platforms") or {})
needs_restart = []
for name, info in plats.items():
    if not isinstance(info, dict):
        continue
    writer = info.get("writer_pid")
    current = snap.get("pid")
    writer_start = info.get("writer_start_time")
    current_start = snap.get("start_time")
    old_writer = (writer is not None and current is not None and writer != current) or (
        writer_start is not None and current_start is not None and writer_start != current_start)
    if old_writer:
        prior = prev.get("platforms", {}).get(name, {})
        if not prior.get("stale_writer_alerted"):
            changed = True
            lines.append(f"🟦 Gateway platform '{name}' status is stale (previous gateway process); current status unknown.")
        cur["platforms"][name] = {"bad_since": None, "state": "unknown", "stale_writer_alerted": True}
        continue
    bad = str(info.get("state") or "") in UNHEALTHY
    seen_bad_since = prev.get("platforms", {}).get(name, {}).get("bad_since")
    if bad:
        if not seen_bad_since:
            seen_bad_since = now
            changed = True
        cur["platforms"][name] = {"bad_since": seen_bad_since,
                                  "state": info.get("state"),
                                  "err": str(info.get("error_code") or "")[:40]}
        held = now - int(seen_bad_since)
        if held >= PLATFORM_GRACE and not prev.get("platforms", {}).get(name, {}).get("alerted"):
            cur["platforms"][name]["alerted"] = True
            changed = True
            lines.append(f"🟦 Gateway platform '{name}' unhealthy for {held//60} min "
                         f"({info.get('error_code') or 'no error code'}); no automatic restart.")
        elif prev.get("platforms", {}).get(name, {}).get("alerted"):
            cur["platforms"][name]["alerted"] = True
    else:
        if seen_bad_since:
            changed = True
            lines.append(f"🟦 Gateway platform '{name}' recovered.")
        cur["platforms"][name] = {"bad_since": None, "state": info.get("state")}

# any state change (not just the listed ones) should count as "changed"
for name, rec in cur["platforms"].items():
    if rec.get("bad_since") != prev.get("platforms", {}).get(name, {}).get("bad_since"):
        changed = True

# ── 3. state.db growth guard ──────────────────────────────────────────────
db_gb = 0.0
try:
    db_gb = os.path.getsize(db_path) / 1e9
except Exception:
    pass
if db_gb >= DB_WARN_GB and not prev.get("db_alerted"):
    changed = True
    cur["db_alerted"] = True
    lines.append(f"🟦 state.db is {db_gb:.2f} GB — every unclean boot pays a multi-minute "
                 f"quick_check, which is what wedges the loop. Prune/optimize it.")
elif db_gb < DB_WARN_GB - 0.3 and prev.get("db_alerted"):
    changed = True
    cur["db_alerted"] = False
    lines.append(f"🟦 state.db back under control ({db_gb:.2f} GB).")

# ── 4. hard delivery failures in the recent log tail ──────────────────────
# A platform can read "connected" in the snapshot while every inbound message is
# refused (the adapter is gone from the registry but its client keeps
# dispatching), so also scan a bounded tail of the logs for hard signatures.
# Network timeouts are deliberately NOT signatures: they are constant here, and
# alerting on them would train the operator to ignore this report.
LOG_WINDOW = 1800          # only lines newer than 30 min count
REARM_AFTER = 3600         # a signature must stay gone this long before re-arming
TAIL_BYTES = max(1, int(tail_bytes))
TS_RE = re.compile(r"^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})")
SIGNATURES = [
    ("inbound_refused", re.compile(r"Error handling message: (?:not_found|RuntimeStoreError)")),
    ("reconnect_loop", re.compile(r"failing/reconnecting continuously")),
    ("fatal_adapter", re.compile(r"Fatal \w+ adapter error")),
    ("send_refused", re.compile(r"Failed to send .*message.*"
                                r"(?:Not enough rights|Chat not found|bot was blocked|Forbidden)")),
]


def tail_text(path, limit=TAIL_BYTES):
    try:
        size = os.path.getsize(path)
        with open(path, "rb") as fh:
            if size > limit:
                fh.seek(size - limit)
                fh.readline()          # drop the half line we landed in
            return fh.read().decode("utf-8", "replace")
    except Exception:
        return ""

fresh = {}
for log_path in [p for p in gw_logs.split(os.pathsep) if p]:
    for raw in tail_text(log_path).splitlines():
        m = TS_RE.match(raw)
        if not m:
            continue                   # traceback continuation lines carry no stamp
        try:
            ts = datetime.fromisoformat(m.group(1)).timestamp()   # logging writes local time
        except Exception:
            continue
        if now - ts > LOG_WINDOW:
            continue
        for name, rx in SIGNATURES:
            if rx.search(raw) and ts > fresh.get(name, 0):
                fresh[name] = ts

cur["sig"] = {}
for name, _rx in SIGNATURES:
    was = prev.get("sig", {}).get(name, {}) or {}
    seen = fresh.get(name)
    if seen:
        cur["sig"][name] = {"last_seen": int(seen), "alerted": True}
        if not was.get("alerted"):
            changed = True
            lines.append(f"🟦 Gateway delivery failure ({name}) in the log at "
                         f"{datetime.fromtimestamp(seen).strftime('%H:%M:%S')} — platform state may "
                         f"still read 'connected'; check the adapter is in the registry.")
    elif was.get("alerted") and now - int(was.get("last_seen") or 0) > REARM_AFTER:
        cur["sig"][name] = {"last_seen": int(was.get("last_seen") or 0), "alerted": False}
        changed = True
        lines.append(f"🟦 Gateway delivery failure ({name}) signature gone for an hour; monitoring again.")
    else:
        cur["sig"][name] = {"last_seen": int(was.get("last_seen") or 0),
                            "alerted": bool(was.get("alerted"))}
        if cur["sig"][name] != was:
            changed = True

# ── report, never restart ─────────────────────────────────────────────────
if not lines and not changed:
    sys.exit(0)

try:
    tmp = sstate_path + ".tmp"
    with open(tmp, "w") as fh:
        json.dump(cur, fh)
    os.replace(tmp, sstate_path)
except Exception:
    pass

if lines:
    print("\n".join(lines))
PY
exit 0
