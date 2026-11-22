#!/usr/bin/env bash
# Cron entry point: drain the Devio mention-reply queue (see .py for semantics).
# flock guards the read-modify-write rewrite of queue.txt so an overlapping cron
# tick / manual run can never drop still-unfired entries.
set -uo pipefail
REPLIES_DIR="${REPLIES_DIR:-/opt/data/.hermes/queued-replies}"
mkdir -p "$REPLIES_DIR"
exec 9>"$REPLIES_DIR/.firer.lock"
if ! flock -w 200 9; then exit 0; fi
exec python3 /opt/data/scripts/devio-queued-replies-firer.py
