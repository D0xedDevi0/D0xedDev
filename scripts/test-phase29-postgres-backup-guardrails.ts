import { strict as assert } from 'node:assert';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath: string) => readFileSync(join(repoRoot, relativePath), 'utf8');

const scriptPath = 'scripts/postgres-backup.sh';
const docsPath = 'docs/POSTGRES_BACKUPS.md';
const script = read(scriptPath);
const docs = read(docsPath);
const todo = read('docs/TODO.md');
const pkg = JSON.parse(read('package.json')) as { scripts?: Record<string, string> };
const mode = statSync(join(repoRoot, scriptPath)).mode & 0o777;

function includes(source: string, needle: string, message: string): void {
  assert.ok(source.includes(needle), message);
}

function notIncludes(source: string, needle: string, message: string): void {
  assert.ok(!source.includes(needle), message);
}

includes(script, 'PostgreSQL Backup Guardrail', 'backup script must identify itself');
includes(script, 'set -euo pipefail', 'backup script must fail closed');
includes(script, 'DATABASE_URL', 'backup script must read DATABASE_URL from env only');
includes(script, 'pg_dump', 'backup script must use pg_dump');
includes(script, '--format=custom', 'backup script must produce custom-format pg_dump artifacts');
includes(script, 'sha256sum', 'backup script must create checksum artifacts');
includes(script, 'pg_restore --list', 'backup script must verify the backup with a non-destructive restore-list');
includes(script, 'mktemp -d', 'backup script must use a private temp directory');
includes(script, 'trap cleanup EXIT', 'backup script must clean temp data');
includes(script, 'chmod 700', 'backup output dir must be private');
includes(script, 'umask 077', 'backup files must be owner-only by default');
includes(script, 'RETENTION_DAYS', 'backup script must support retention policy');
includes(script, 'DRY_RUN', 'backup script must expose dry-run mode');
includes(script, 'redact_database_url', 'backup script must redact connection strings before printing');
includes(script, 'postgres-backup-', 'backup artifacts must have a stable timestamped prefix');
includes(script, 'OFFSITE_TARGET', 'backup script must document offsite handoff without performing implicit upload');
notIncludes(script, 'echo "$DATABASE_URL"', 'backup script must never print raw DATABASE_URL');
notIncludes(script, 'set -x', 'backup script must not enable shell xtrace');
notIncludes(script, 'psql ', 'backup script must not run SQL mutations');
notIncludes(script, 'dropdb', 'backup script must never drop databases');
notIncludes(script, 'createdb', 'backup script must not create databases during backup');
notIncludes(script, 'pg_restore --dbname', 'backup script must not restore into a live database');
assert.equal(mode & 0o111, 0o111, 'backup script must be executable');

for (const heading of [
  '# PostgreSQL Automated Backups',
  '## Safety contract',
  '## One-shot backup command',
  '## Schedule recommendation',
  '## Restore rehearsal',
  '## Alerting and monitoring',
  '## Offsite retention',
  '## Incident response handoff',
]) {
  includes(docs, heading, `docs must include heading: ${heading}`);
}

for (const required of [
  'No raw `DATABASE_URL`',
  'pg_restore --list',
  'sha256sum -c',
  'POSTGRES_BACKUP_DIR',
  'RETENTION_DAYS',
  'OFFSITE_TARGET',
  'docs/INCIDENT_RESPONSE.md',
]) {
  includes(docs, required, `docs must mention ${required}`);
}

const credentialPattern = /postgres(?:ql)?:\/\/[^\s*/:]+:[^\s*/@]+@/i;
assert.ok(!credentialPattern.test(docs), 'docs must not include live-looking credentials');

assert.equal(pkg.scripts?.['ops:postgres-backup'], 'bash scripts/postgres-backup.sh', 'package.json must expose ops:postgres-backup');
assert.equal(pkg.scripts?.['test:phase29-postgres-backup'], 'npx tsx scripts/test-phase29-postgres-backup-guardrails.ts', 'package.json must expose test:phase29-postgres-backup');
includes(todo, '✅ Set up PostgreSQL automated backups', 'TODO must mark PostgreSQL backup lane complete');

console.log('phase29 postgres backup guardrail contract passed');
