#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# D0xedDev Agent Hub — Deploy Lock Helper
# ═══════════════════════════════════════════════════════════
#
# Usage (source this file in deploy.sh):
#   source scripts/deploy-lock.sh
#   acquire_deploy_lock    # at start of deploy
#   release_deploy_lock    # at end of deploy (also registered in trap)
#
# Or call directly for manual checks:
#   ./scripts/deploy-lock.sh check    # check if a lock is held
#   ./scripts/deploy-lock.sh clear    # force-clear a stale lock (manual)

set -euo pipefail

LOCK_FILE="/tmp/d0xeddev-deploy.lock"
LOCK_MAX_AGE_SECS=1800  # 30 minutes — stale lock threshold

# ── Helpers ───────────────────────────────────────────────
_lock_info()  { echo "[LOCK] $*"; }
_lock_warn()  { echo "[LOCK] ⚠️  $*" >&2; }
_lock_error() { echo "[LOCK] ❌ $*" >&2; }

# ── acquire_deploy_lock ───────────────────────────────────
# Writes PID + timestamp to LOCK_FILE.
# Fails if a non-stale lock already exists.
acquire_deploy_lock() {
  local current_pid=$$
  local now
  now=$(date +%s)

  if [[ -f "$LOCK_FILE" ]]; then
    local lock_pid lock_ts
    lock_pid=$(awk 'NR==1{print $1}' "$LOCK_FILE" 2>/dev/null || echo 0)
    lock_ts=$(awk 'NR==2{print $1}' "$LOCK_FILE" 2>/dev/null || echo 0)
    local age=$(( now - lock_ts ))

    if [[ "$age" -gt "$LOCK_MAX_AGE_SECS" ]]; then
      _lock_warn "Stale lock detected (${age}s old, PID ${lock_pid}) — clearing automatically."
      rm -f "$LOCK_FILE"
    elif kill -0 "$lock_pid" 2>/dev/null; then
      _lock_error "Deploy already in progress (PID ${lock_pid}, started ${age}s ago)."
      _lock_error "If this is wrong, remove the lock manually:"
      _lock_error "  rm $LOCK_FILE"
      exit 1
    else
      _lock_warn "Lock held by dead process ${lock_pid} — clearing."
      rm -f "$LOCK_FILE"
    fi
  fi

  {
    echo "$current_pid"
    echo "$now"
    echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
    echo "${GITHUB_RUN_ID:-manual}"
  } > "$LOCK_FILE"

  _lock_info "Deploy lock acquired (PID ${current_pid})"
}

# ── release_deploy_lock ───────────────────────────────────
# Removes LOCK_FILE only if it belongs to the current PID.
release_deploy_lock() {
  if [[ -f "$LOCK_FILE" ]]; then
    local lock_pid
    lock_pid=$(awk 'NR==1{print $1}' "$LOCK_FILE" 2>/dev/null || echo 0)
    if [[ "$lock_pid" == "$$" ]]; then
      rm -f "$LOCK_FILE"
      _lock_info "Deploy lock released (PID $$)"
    else
      _lock_warn "Lock belongs to PID ${lock_pid}, not releasing."
    fi
  fi
}

# ── Standalone CLI ────────────────────────────────────────
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
  cmd="${1:-check}"
  case "$cmd" in
    check)
      if [[ -f "$LOCK_FILE" ]]; then
        lock_pid=$(awk 'NR==1{print $1}' "$LOCK_FILE")
        lock_ts=$(awk 'NR==2{print $1}' "$LOCK_FILE")
        lock_date=$(awk 'NR==3{print $1}' "$LOCK_FILE")
        lock_run=$(awk 'NR==4{print $1}' "$LOCK_FILE")
        now=$(date +%s)
        age=$(( now - lock_ts ))
        echo "Lock file: $LOCK_FILE"
        echo "  PID:     $lock_pid"
        echo "  Started: $lock_date  (${age}s ago)"
        echo "  Run ID:  $lock_run"
        if [[ "$age" -gt "$LOCK_MAX_AGE_SECS" ]]; then
          echo "  Status:  STALE (older than ${LOCK_MAX_AGE_SECS}s)"
        elif kill -0 "$lock_pid" 2>/dev/null; then
          echo "  Status:  ACTIVE"
        else
          echo "  Status:  DEAD PROCESS"
        fi
      else
        echo "No deploy lock active ($LOCK_FILE does not exist)."
      fi
      ;;
    clear)
      if [[ -f "$LOCK_FILE" ]]; then
        rm -f "$LOCK_FILE"
        echo "Lock file removed: $LOCK_FILE"
      else
        echo "No lock to clear."
      fi
      ;;
    *)
      echo "Usage: $0 [check|clear]"
      exit 1
      ;;
  esac
fi
