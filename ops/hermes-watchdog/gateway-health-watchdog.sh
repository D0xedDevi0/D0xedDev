#!/bin/sh
# gateway-health-watchdog.sh — silent-when-healthy guard for the gateway's runtime.
#
# What it catches (each was a real, repeated failure on this box):
#   1. heartbeat snapshot going stale  → event loop wedged (state.db quick_check on boot,
#      cargo-culted restart loops).
#   2. a messaging platform stuck in retrying/fatal/error for a sustained window
#      (Discord websocket flaps under event-loop starvation).
#   3. state.db growing back into multi-GB territory, which is what makes (1) recur.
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

mkdir -p "$SCRATCH"

# Single instance; a slow run must never stack.
exec 9>"$LOCK"
flock -n 9 2>/dev/null || exit 0

NOW=$(date -u +%s)

python3 - "$STATE" "$SSTATE" "$DB" "$NOW" "$RESTART" <<'PY'
import json, os, subprocess, sys, time

state_path, sstate_path, db_path, now_s, restart = sys.argv[1:6]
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
