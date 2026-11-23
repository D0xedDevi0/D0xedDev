import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(repoRoot, 'scripts/deploy-compose.sh');
const tmp = mkdtempSync(join(tmpdir(), 'd0xed-compose-env-'));
const bin = join(tmp, 'bin');

try {
  spawnSync('git', ['init', '-q'], { cwd: tmp, stdio: 'inherit' });
  spawnSync('mkdir', ['-p', bin], { stdio: 'inherit' });
  writeFileSync(join(bin, 'docker'), '#!/usr/bin/env bash\nif [[ "$1" == "compose" && "$2" == "version" ]]; then exit 0; fi\nexit 0\n');
  spawnSync('chmod', ['+x', join(bin, 'docker')], { stdio: 'inherit' });
  writeFileSync(join(tmp, 'docker-compose.yml'), 'services:\n  app:\n    image: busybox\n');
  writeFileSync(join(tmp, '.env'), [
    'ADMIN_WALLET=your-wallet',
    'BASE_RPC_URL=your-base-rpc-url',
    'X402_PAYMENT_ADDRESS=0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e',
    'SESSION_SECRET=0123456789abcdef0123456789abcdef',
    'DATABASE_URL=postgresql://devio:devio@postgresql:5432/d0xeddev',
    '',
  ].join('\n'));
  writeFileSync(join(tmp, '.env.github-actions-runtime'), [
    'ADMIN_WALLET=0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e',
    'BASE_RPC_URL=https://mainnet.base.org',
    '',
  ].join('\n'));

  const syntax = spawnSync('bash', ['-n', script], { cwd: repoRoot, encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr || syntax.stdout);

  const run = spawnSync('bash', ['-c', `source ${JSON.stringify(script)} >/tmp/d0xed-source.log 2>&1 || true; prepare_runtime_env_file .compose.runtime.env`], {
    cwd: tmp,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      SKIP_CANONICAL_SYNC: 'true',
    },
  });

  assert.equal(run.status, 0, `prepare_runtime_env_file failed\nstdout=${run.stdout}\nstderr=${run.stderr}`);
  const envFile = readFileSync(join(tmp, '.compose.runtime.env'), 'utf8');
  assert.match(envFile, /^ADMIN_WALLET=0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e$/m);
  assert.match(envFile, /^BASE_RPC_URL=https:\/\/mainnet\.base\.org$/m);
  // prepare_runtime_env_file fails closed without a PostgreSQL DSN (it refuses to deploy a
  // degraded registry), so the fixture must carry a valid one - and the merge must keep it
  // untouched.
  assert.match(envFile, /^DATABASE_URL=postgresql:\/\/devio:devio@postgresql:5432\/d0xeddev$/m);
  assert.doesNotMatch(envFile, /^ADMIN_WALLET=$/m);
  assert.doesNotMatch(envFile, /^BASE_RPC_URL=$/m);
  assert.doesNotMatch(envFile, /^ADMIN_WALLET=your-wallet$/m);
  assert.doesNotMatch(envFile, /^BASE_RPC_URL=your-base-rpc-url$/m);
  console.log('compose env overlay regression passed');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
