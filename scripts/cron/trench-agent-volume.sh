#!/usr/bin/env bash
# Precompute Base agent-narrative DEX volume snapshot for Trench Radar.
# Runs ~3 min before each trench-radar digest. Read-only GeckoTerminal pull, no auth.
set -e
cd /opt/data/D0XEDDEV
node_modules/.bin/tsx scripts/trench-base-agent-volume.ts
