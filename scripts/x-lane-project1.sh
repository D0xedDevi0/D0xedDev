#!/usr/bin/env bash
# D0xedDev social lane wrapper — Project 1. Runs on Fly, dispatches to VPS engine.
set -euo pipefail
ssh -i /opt/data/.ssh/hostinger_d0xeddev -o BatchMode=yes -o ConnectTimeout=15 -o StrictHostKeyChecking=no root@72.61.126.246 \
  'bash /root/.hermes/docker-data/D0XEDDEV/scripts/run-social-scheduled-slot.sh project_1'
