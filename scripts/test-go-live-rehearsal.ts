import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath: string) => readFileSync(join(repoRoot, relativePath), 'utf8');

const script = read('scripts/go-live-rehearsal.sh');
const goLive = read('scripts/go-live.sh');
const pkg = JSON.parse(read('package.json')) as { scripts?: Record<string, string> };

function assertIncludes(source: string, needle: string, message: string): void {
  assert.ok(source.includes(needle), message);
}

function assertNotIncludes(source: string, needle: string, message: string): void {
  assert.ok(!source.includes(needle), message);
}

assertIncludes(script, 'Dry-Run Go-Live Rehearsal', 'rehearsal script must identify itself as a dry-run rehearsal');
assertIncludes(script, 'Safety contract:', 'rehearsal must print an explicit safety contract');
assertIncludes(script, 'no deploy, no PM2 restart, no DB migration, no live social posts, no on-chain burns', 'safety contract must ban side effects');
assertIncludes(script, 'bash -n scripts/go-live.sh', 'rehearsal must syntax-check go-live.sh');
assertIncludes(script, 'bash -n scripts/deploy.sh', 'rehearsal must syntax-check deploy.sh');
assertIncludes(script, 'bash -n scripts/env-check.sh', 'rehearsal must syntax-check env-check.sh');
assertIncludes(script, 'bash -n scripts/verify-mainnet.sh', 'rehearsal must syntax-check verify-mainnet.sh');
assertIncludes(script, 'bash -n scripts/validate-deploy.sh', 'rehearsal must syntax-check validate-deploy.sh');
assertIncludes(script, 'npx --no-install tsx scripts/smoke-test.ts --help', 'rehearsal must parse-check smoke-test.ts without installing packages or requiring a server');
assertIncludes(script, 'SOCIAL_DRY_RUN=false', 'rehearsal must inspect social live-write gate');
assertIncludes(script, 'FLYWHEEL_DRY_RUN=false', 'rehearsal must inspect flywheel live-write gate');
assertIncludes(script, 'FARCASTER_DRY_RUN=false', 'rehearsal must inspect Farcaster live-write gate');
assertIncludes(script, 'MOLTBOOK_DRY_RUN=false', 'rehearsal must inspect Moltbook live-write gate');
assertIncludes(script, 'VISUAL_MEDIA_PROVIDER_CALLS_ENABLED=true', 'rehearsal must inspect paid visual provider gate');
assertIncludes(script, 'VISUAL_MEDIA_PROVIDER_APPROVED=APPROVE VISUAL GENERATION', 'rehearsal must inspect paid visual provider approval token');
assertIncludes(script, 'SOCIAL_LIVE_POSTING_APPROVED=APPROVE\\ EXECUTION', 'rehearsal must inspect hard live-posting approval token');
assertIncludes(script, 'normalize_env_value', 'rehearsal must normalize quoted env values before gate inspection');
assertNotIncludes(script, '^VISUAL_MEDIA_PROVIDER_APPROVED=APPROVE VISUAL GENERATION$', 'rehearsal must not rely on raw unquoted approval-token grep');
assertIncludes(script, 'openssl s_client', 'rehearsal must do strict TLS certificate inspection');
assertIncludes(script, 'subjectAltName', 'TLS check must inspect SANs');
assertIncludes(script, 'API_HOST="${API_HOST%%:*}"', 'TLS check must strip URL ports before SAN comparison');
assertIncludes(script, 'mktemp -d', 'rehearsal must use a private temporary directory');
assertIncludes(script, 'trap cleanup EXIT', 'rehearsal must clean up temporary probe artifacts');
assertIncludes(script, '$API_ORIGIN/health', 'rehearsal must probe public API health');
assertIncludes(script, '"status"', 'health check must require JSON status marker');
assertIncludes(script, 'Do not run live activation yet', 'rehearsal failure must block go-live');

const normalizer = script.match(/^normalize_env_value\(\) \{\n[\s\S]*?^}\n/m);
assert.ok(normalizer, 'rehearsal must define normalize_env_value');
const tempDir = mkdtempSync(join(tmpdir(), 'go-live-rehearsal-test-'));
try {
  const normalizerTest = join(tempDir, 'normalize-env-value.sh');
  writeFileSync(
    normalizerTest,
    `#!/usr/bin/env bash
set -euo pipefail
${normalizer[0]}
[[ "$(normalize_env_value '"APPROVE VISUAL GENERATION"')" == "APPROVE VISUAL GENERATION" ]]
[[ "$(normalize_env_value "'APPROVE EXECUTION'")" == "APPROVE EXECUTION" ]]
[[ "$(normalize_env_value $' false\\r')" == "false" ]]
`,
  );
  execFileSync('bash', [normalizerTest], { stdio: 'inherit' });
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

const forbiddenSideEffects = [
  'bash "$SCRIPT_DIR/deploy.sh"',
  'bash scripts/deploy.sh',
  './scripts/deploy.sh',
  'pm2 reload',
  'pm2 restart',
  'pm2 stop',
  'pm2 start',
  'pm2 delete',
  'prisma migrate deploy',
  'prisma db push',
  'hardhat run scripts/deploy',
  'deploy-mainnet.sh',
  'FLYWHEEL_DRY_RUN=false\n',
  'SOCIAL_DRY_RUN=false\n',
  '>> .env',
  'sed -i',
  'perl -i',
];
for (const forbidden of forbiddenSideEffects) {
  assertNotIncludes(script, forbidden, `rehearsal must not contain side-effect command: ${forbidden}`);
}

assertIncludes(goLive, 'Each phase requires manual confirmation before proceeding.', 'canonical go-live script should remain interactive/manual');
assert.equal(pkg.scripts?.['test:go-live-rehearsal'], 'npx tsx scripts/test-go-live-rehearsal.ts', 'package.json must expose test:go-live-rehearsal');
assert.equal(pkg.scripts?.['go-live:rehearsal'], 'bash scripts/go-live-rehearsal.sh', 'package.json must expose go-live:rehearsal');

console.log('go-live rehearsal contract checks passed');
