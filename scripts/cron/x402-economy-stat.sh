#!/usr/bin/env bash
# x402 agent-economy stat (cron wrapper). READ-ONLY onchain USDC pull.
# No private key: reads Transfer logs to the DEVIO x402 wallet via Alchemy RPC.
# Writes data/x402-economy.json — the scheduled alpha lanes cite this as proof.
set -e
cd /opt/data/D0XEDDEV
set -a; . /opt/data/.env.d0xeddev_populated; set +a
node_modules/.bin/tsx scripts/x402-agent-economy-stat.ts
