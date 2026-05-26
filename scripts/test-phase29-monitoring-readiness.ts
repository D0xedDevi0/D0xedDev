import { strict as assert } from 'node:assert';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath: string) => readFileSync(join(repoRoot, relativePath), 'utf8');
const assertIncludes = (haystack: string, needle: string, message: string) => {
  assert.ok(haystack.includes(needle), message);
};
const assertNotIncludes = (haystack: string, needle: string, message: string) => {
  assert.ok(!haystack.includes(needle), message);
};

const packageJson = JSON.parse(read('package.json')) as { scripts?: Record<string, string> };
const monitorScriptPath = join(repoRoot, 'scripts', 'monitoring-readiness.sh');
const monitorScript = read('scripts/monitoring-readiness.sh');
const docs = read('docs/MONITORING.md');
const datadogWorkflow = read('.github/workflows/datadog-synthetics.yml');
const uptimeWorkflow = read('.github/workflows/uptime-monitor.yml');
const todo = read('docs/TODO.md');

assert.equal(packageJson.scripts?.['ops:monitoring-readiness'], 'bash scripts/monitoring-readiness.sh', 'package must expose monitoring readiness runner');
assert.equal(packageJson.scripts?.['test:phase29-monitoring-readiness'], 'npx tsx scripts/test-phase29-monitoring-readiness.ts', 'package must expose monitoring contract test');

const monitorScriptMode = statSync(monitorScriptPath).mode & 0o777;
assert.equal(monitorScriptMode & 0o111, 0o111, 'monitoring readiness script must be executable');
assertIncludes(monitorScript, 'Safety contract', 'script must declare safety contract');
assertIncludes(monitorScript, 'No deploys, restarts, migrations, live posts, provider calls, or on-chain writes', 'script must forbid side effects');
assertIncludes(monitorScript, 'DD_API_KEY', 'script must check Datadog API key presence');
assertIncludes(monitorScript, 'DD_APP_KEY', 'script must check Datadog app key presence');
assertIncludes(monitorScript, 'SENTRY_DSN_FRONTEND', 'script must check frontend Sentry DSN presence');
assertIncludes(monitorScript, 'NEXT_PUBLIC_SENTRY_DSN_FRONTEND', 'script must check public Sentry DSN presence');
assertIncludes(monitorScript, 'PM2_PUBLIC_KEY', 'script must check PM2 monitoring presence');
assertIncludes(monitorScript, 'https://api.d0xeddev.com/health', 'script must probe app health');
assertIncludes(monitorScript, 'https://api.d0xeddev.com/api/social/status', 'script must probe social app status');
assertIncludes(monitorScript, 'https://d0xeddev.com/api/social/status', 'script must probe public social status');
assertIncludes(monitorScript, 'redact_value', 'script must redact env values');
assertIncludes(monitorScript, 'MONITORING_STRICT', 'script must support strict mode');
assertIncludes(monitorScript, 'mktemp -d', 'script must use private temp directory');
assertIncludes(monitorScript, 'trap cleanup EXIT', 'script must clean temp files');
assertIncludes(monitorScript, 'curl -fsSL --max-time 20 --connect-timeout 8 -o "$body_file"', 'JSON probes must follow redirects before checking response markers');
assertIncludes(monitorScript, 'curl -fsS', 'script must use read-only HTTP probes');

const forbiddenCommands = [
  'pm2 restart',
  'pm2 reload',
  'pm2 stop',
  'docker compose up',
  'docker restart',
  'prisma migrate',
  'prisma db push',
  'mainnet:launch',
  'deploy-mainnet.sh',
  'SOCIAL_DRY_RUN=false',
  'FLYWHEEL_DRY_RUN=false',
  'FARCASTER_DRY_RUN=false',
  'MOLTBOOK_DRY_RUN=false',
];
for (const command of forbiddenCommands) {
  assertNotIncludes(monitorScript, command, `monitoring readiness script must not contain side-effect command: ${command}`);
}

assertIncludes(docs, '## 9. Phase 29 Monitoring Readiness Guardrail', 'docs must include monitoring readiness title');
for (const heading of [
  '### Safety contract',
  '### One-shot command',
  '### Datadog synthetics',
  '### Prometheus / metrics handoff',
  '### Sentry and PM2 checks',
  '### Alert thresholds',
  '### Incident response handoff',
]) {
  assertIncludes(docs, heading, `docs missing ${heading}`);
}
assertIncludes(docs, 'MONITORING_STRICT=true', 'docs must document strict mode');
assertIncludes(docs, 'DD_API_KEY', 'docs must document Datadog secrets');
assertIncludes(docs, 'Prometheus', 'docs must document Prometheus handoff');
assertIncludes(docs, 'No live activation', 'docs must explicitly avoid live activation');
assert.doesNotMatch(docs, /DD_API_KEY\s*=\s*(?!<|\[|your-|$)[A-Za-z0-9_\-]{12,}/, 'docs must not include live-looking DD_API_KEY values');
assert.doesNotMatch(docs, /DD_APP_KEY\s*=\s*(?!<|\[|your-|$)[A-Za-z0-9_\-]{12,}/, 'docs must not include live-looking DD_APP_KEY values');

assertIncludes(datadogWorkflow, 'DataDog/synthetics-ci-github-action', 'Datadog workflow must keep synthetics action');
assertIncludes(datadogWorkflow, 'secrets.DD_API_KEY', 'Datadog workflow must use GitHub secret for API key');
assertIncludes(datadogWorkflow, 'secrets.DD_APP_KEY', 'Datadog workflow must use GitHub secret for app key');
assertIncludes(uptimeWorkflow, 'https://api.d0xeddev.com/health', 'uptime workflow must monitor API health');
assertIncludes(uptimeWorkflow, 'https://www.d0xeddev.com', 'uptime workflow must monitor frontend');
assertIncludes(todo, '✅ Configure DataDog/Prometheus monitoring', 'TODO must mark monitoring complete after contract passes');

console.log('phase29 monitoring readiness contract passed');
