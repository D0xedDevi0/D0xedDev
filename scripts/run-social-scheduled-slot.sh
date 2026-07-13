#!/usr/bin/env bash
set -euo pipefail

repo="${D0XEDDEV_REPO:-/root/.hermes/docker-data/D0XEDDEV}"
service="${D0XEDDEV_SOCIAL_LISTENER_SERVICE:-d0xeddev-social-listener.service}"
slot="${1:-${SOCIAL_SCHEDULED_SLOT:-}}"

if [[ -z "$slot" ]]; then
  echo "[social-scheduled-slot] missing slot" >&2
  exit 2
fi

listener_was_active=false
if systemctl is-active --quiet "$service"; then
  listener_was_active=true
  systemctl stop "$service"
fi

restore_listener() {
  if [[ "$listener_was_active" == "true" ]]; then
    systemctl start "$service"
  fi
}
trap restore_listener EXIT

cd "$repo"
SOCIAL_SCHEDULED_SLOT="$slot" npx tsx scripts/social-scheduled-slot.ts
