# PostgreSQL Automated Backups

Phase 29 keeps production activation boring: backups must be repeatable, private, verified, and reversible before more live flags move. This runbook documents the repo-level guardrail script for PostgreSQL logical backups.

## Safety contract

- No raw `DATABASE_URL` values may be printed, committed, pasted into chat, or stored in docs.
- The backup script reads `DATABASE_URL` from the environment or secret manager only.
- The script uses `pg_dump` and `pg_restore --list`; it does not run SQL mutations or restore into any live database.
- Backup artifacts, checksums, and restore-list files are written under an operator-controlled `POSTGRES_BACKUP_DIR` with owner-only permissions.
- Offsite uploads are an explicit human-reviewed step; `OFFSITE_TARGET` is reported as a handoff hint, not an implicit upload trigger.
- If a backup fails, do not flip go-live flags. Follow `docs/INCIDENT_RESPONSE.md` and keep social/trading/on-chain activation gated.

## One-shot backup command

Run from the production host or a host that has network access to the PostgreSQL database and the PostgreSQL client tools installed:

```bash
export DATABASE_URL="$PRODUCTION_DATABASE_URL"
export POSTGRES_BACKUP_DIR=/var/backups/d0xeddev/postgres
export RETENTION_DAYS=14
bash scripts/postgres-backup.sh
```

Dry-run prerequisite check:

```bash
DRY_RUN=true DATABASE_URL="$PRODUCTION_DATABASE_URL" bash scripts/postgres-backup.sh
```

Expected artifacts:

- `postgres-backup-<UTC_TIMESTAMP>.dump` — custom-format logical backup.
- `postgres-backup-<UTC_TIMESTAMP>.dump.sha256` — checksum for integrity verification.
- `postgres-backup-<UTC_TIMESTAMP>.dump.restore-list.txt` — non-destructive `pg_restore --list` output.

## Schedule recommendation

Use the platform scheduler that already owns production maintenance, but keep the command simple and observable:

```cron
17 5 * * * cd /opt/d0xeddev && DATABASE_URL="$PRODUCTION_DATABASE_URL" POSTGRES_BACKUP_DIR=/var/backups/d0xeddev/postgres RETENTION_DAYS=14 bash scripts/postgres-backup.sh >> /var/log/d0xeddev/postgres-backup.log 2>&1
```

Recommended cadence:

- Daily logical backup before business-hour automation.
- Keep at least 14 local daily points while disk allows.
- Copy the newest backup + checksum offsite after checksum verification.
- Review logs after deploys that touch Prisma schema, payments, sponsorships, agents, tasks, or social metrics.

## Restore rehearsal

Never test restore into production. Use a disposable database or isolated staging host.

Minimum non-destructive checks:

```bash
sha256sum -c /var/backups/d0xeddev/postgres/postgres-backup-<UTC_TIMESTAMP>.dump.sha256
pg_restore --list /var/backups/d0xeddev/postgres/postgres-backup-<UTC_TIMESTAMP>.dump | head -40
```

Full rehearsal outline:

1. Create a temporary/staging PostgreSQL database outside production.
2. Verify checksum with `sha256sum -c`.
3. Inspect schema objects with `pg_restore --list`.
4. Restore with explicit staging credentials only after operator approval.
5. Run app-level read-only smoke checks against staging.
6. Drop the staging database when rehearsal evidence is captured.

## Alerting and monitoring

Alert if any of these happen:

- Backup script exits non-zero.
- No new `.dump` appears inside the expected 24-hour window.
- Checksum verification fails.
- Restore-list is empty or missing expected tables such as `agents`, `tasks`, `agent_payments`, `sponsorship_submissions`, or `social_metrics`.
- Backup directory usage approaches the host disk budget.

Suggested monitoring probes:

```bash
find /var/backups/d0xeddev/postgres -name 'postgres-backup-*.dump' -mtime -1 -size +1k -print -quit
sha256sum -c /var/backups/d0xeddev/postgres/postgres-backup-<UTC_TIMESTAMP>.dump.sha256
```

## Offsite retention

After the local checksum passes, offload both the `.dump` and `.sha256` files to an approved private storage target. Keep offsite credentials outside this repo.

Use `OFFSITE_TARGET` only as an operator-visible label in the guardrail output:

```bash
OFFSITE_TARGET=s3://private-backups/d0xeddev/postgres bash scripts/postgres-backup.sh
```

The script intentionally does not upload by itself. That keeps backup creation separate from cloud credentials and avoids accidental secret exposure in CI logs.

## Incident response handoff

If backups are stale, corrupted, or missing:

1. Treat it as a Phase 29 operational incident.
2. Keep `SOCIAL_DRY_RUN`, `FLYWHEEL_DRY_RUN`, `FARCASTER_DRY_RUN`, `MOLTBOOK_DRY_RUN`, and live-write approval gates closed.
3. Follow `docs/INCIDENT_RESPONSE.md` for severity, communications, and recovery cadence.
4. Capture the failed command, timestamp, host, and redacted environment presence only.
5. Re-run `DRY_RUN=true` first, then one real backup after the prerequisite issue is fixed.
