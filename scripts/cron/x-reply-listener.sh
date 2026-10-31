#!/usr/bin/env bash
# Complete mention watcher (credit-free internal API).
# Uses NotificationsTimeline("All") + "Mentions" -- NOT `xurl mentions`, whose
# Mentions timeline freezes for ~20h and silently drops replies.
# Silent when there is nothing new (watchdog pattern).
export HOME=/opt/data
export XCLI_COOKIES=/opt/data/.secrets/x-cookies.json
exec /opt/data/xcli-venv/bin/python /opt/data/scripts/reply-listener.py "$@"
