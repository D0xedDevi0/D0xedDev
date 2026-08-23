#!/usr/bin/env bash
# DEVIO Copycat Watch — wrapper that runs the robust Python implementation.
set -uo pipefail
exec python3 /opt/data/D0XEDDEV/scripts/copycat-watch.py "$@"
