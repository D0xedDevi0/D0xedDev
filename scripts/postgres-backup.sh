#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# D0xedDev Phase 29 — PostgreSQL Backup Guardrail
# ═══════════════════════════════════════════════════════════
#
# Creates a non-mutating PostgreSQL logical backup with checksum and a
# restore-list verification. It never prints raw DATABASE_URL and never
# restores into a database.
#
# Usage:
#   DATABASE_URL=postgres://... bash scripts/postgres-backup.sh
#   DRY_RUN=true bash scripts/postgres-backup.sh
#
# Optional env:
#   POSTGRES_BACKUP_DIR=/var/backups/d0xeddev/postgres
#   RETENTION_DAYS=14
#   OFFSITE_TARGET=s3://private-bucket/path/   # informational handoff only

set -euo pipefail
umask 077

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
NC='\033[0m'

POSTGRES_BACKUP_DIR="${POSTGRES_BACKUP_DIR:-./backups/postgres}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
DRY_RUN="${DRY_RUN:-false}"
OFFSITE_TARGET="${OFFSITE_TARGET:-}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
ARTIFACT_PREFIX="postgres-backup-${TIMESTAMP}"
BACKUP_FILE="${POSTGRES_BACKUP_DIR}/${ARTIFACT_PREFIX}.dump"
CHECKSUM_FILE="${BACKUP_FILE}.sha256"
LIST_FILE="${BACKUP_FILE}.restore-list.txt"
TMP_DIR="$(mktemp -d)"
TMP_BACKUP_FILE="${TMP_DIR}/${ARTIFACT_PREFIX}.dump"
TMP_CHECKSUM_FILE="${TMP_BACKUP_FILE}.sha256"
TMP_LIST_FILE="${TMP_BACKUP_FILE}.restore-list.txt"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

pass() { echo -e "${GREEN}[PASS]${NC} $*"; }
warn() { echo -e "${YELLOW}[WARN]${NC} $*"; }
fail() { echo -e "${RED}[FAIL]${NC} $*" >&2; exit 1; }
info() { echo -e "${CYAN}[INFO]${NC} $*"; }

redact_database_url() {
  local value="$1"
  if [[ -z "$value" ]]; then
    printf '<missing>'
    return
  fi
  value="${value//$'\r'/}"
  value="$(printf '%s' "$value" | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//')"
  # Hide credentials while preserving scheme, host, port, and database hint.
  printf '%s' "$value" | sed -E 's#(postgres(ql)?://)[^/@]+@#\1***:***@#; s#([?&](password|pass|token|sslpassword)=)[^&]+#\1***#Ig'
}

redact_offsite_target() {
  local value="$1"
  if [[ -z "$value" ]]; then
    printf '<missing>'
    return
  fi
  printf '%s' "$value" | sed -E 's#://[^/@]+@#://***@#; s#([?&](token|sig|signature|access_key|accesskey|credential|x-amz-signature|x-amz-credential|x-amz-security-token|x-goog-signature|x-goog-credential|awsaccesskeyid|x-oss-signature|x-oss-access-key-id)=)[^&]+#\1***#Ig'
}

require_command() {
  local command_name="$1"
  if command -v "$command_name" >/dev/null 2>&1; then
    pass "$command_name available"
  elif is_true "$DRY_RUN"; then
    warn "$command_name is required for real PostgreSQL backups; missing here during DRY_RUN=true"
  else
    fail "$command_name is required for PostgreSQL backups"
  fi
}

is_true() {
  case "${1,,}" in
    1|true|yes|y|on) return 0 ;;
    *) return 1 ;;
  esac
}

validate_retention_days() {
  if [[ ! "$RETENTION_DAYS" =~ ^[0-9]+$ ]]; then
    fail "RETENTION_DAYS must be an integer"
  fi
  if (( RETENTION_DAYS < 1 )); then
    fail "RETENTION_DAYS must be at least 1"
  fi
}

echo ""
echo -e "${CYAN}D0xedDev PostgreSQL Backup Guardrail${NC}"
echo "  Started UTC:       $(date -u '+%Y-%m-%d %H:%M:%S')"
echo "  Output directory:  $POSTGRES_BACKUP_DIR"
echo "  Retention days:    $RETENTION_DAYS"
echo "  Dry run:           $DRY_RUN"
echo "  Database URL:      $(redact_database_url "${DATABASE_URL:-}")"
echo ""
echo "Safety contract: pg_dump only, checksum verification, pg_restore --list only, no SQL mutations, no live restore, no raw secrets printed."

validate_retention_days
require_command pg_dump
require_command pg_restore
require_command sha256sum
require_command find

if [[ -z "${DATABASE_URL:-}" ]]; then
  fail "DATABASE_URL is required; provide it via environment or secret manager"
fi

mkdir -p "$POSTGRES_BACKUP_DIR"
chmod 700 "$POSTGRES_BACKUP_DIR"

if is_true "$DRY_RUN"; then
  info "DRY_RUN=true; validated prerequisites without creating backup artifacts"
  info "Would write: $BACKUP_FILE"
  exit 0
fi

info "Creating PostgreSQL custom-format backup with pg_dump"
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --file="$TMP_BACKUP_FILE"

if [[ ! -s "$TMP_BACKUP_FILE" ]]; then
  fail "backup artifact was not created or is empty: $TMP_BACKUP_FILE"
fi
pass "backup artifact created: $TMP_BACKUP_FILE"

info "Writing sha256 checksum"
sha256sum "$TMP_BACKUP_FILE" > "$TMP_CHECKSUM_FILE"
sha256sum -c "$TMP_CHECKSUM_FILE"
pass "checksum verified: $TMP_CHECKSUM_FILE"

info "Running non-destructive restore-list verification"
pg_restore --list "$TMP_BACKUP_FILE" > "$TMP_LIST_FILE"
if [[ ! -s "$TMP_LIST_FILE" ]]; then
  fail "pg_restore --list produced no output"
fi
pass "restore-list verification written: $TMP_LIST_FILE"

info "Moving verified artifacts into $POSTGRES_BACKUP_DIR"
mv "$TMP_BACKUP_FILE" "$BACKUP_FILE"
mv "$TMP_CHECKSUM_FILE" "$CHECKSUM_FILE"
mv "$TMP_LIST_FILE" "$LIST_FILE"
pass "verified backup artifacts saved in $POSTGRES_BACKUP_DIR"

info "Applying local retention policy"
find "$POSTGRES_BACKUP_DIR" -type f \
  \( -name 'postgres-backup-*.dump' -o -name 'postgres-backup-*.dump.sha256' -o -name 'postgres-backup-*.dump.restore-list.txt' \) \
  -mtime "+$RETENTION_DAYS" -print -delete
pass "retention cleanup completed for files older than ${RETENTION_DAYS} day(s)"

if [[ -n "$OFFSITE_TARGET" ]]; then
  warn "OFFSITE_TARGET is configured (redacted handoff only): $(redact_offsite_target "$OFFSITE_TARGET")"
  warn "No upload was performed by this guardrail script; use approved offsite tooling after checksum verification."
else
  warn "OFFSITE_TARGET not configured; copy backup + checksum to approved offsite storage after review."
fi

echo ""
echo "Backup complete:"
echo "  artifact: $BACKUP_FILE"
echo "  checksum: $CHECKSUM_FILE"
echo "  restore-list: $LIST_FILE"
