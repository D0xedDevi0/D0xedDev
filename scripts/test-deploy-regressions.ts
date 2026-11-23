import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(join(repoRoot, '.github/workflows/deploy-vps.yml'), 'utf8');
const sshProbeWorkflow = readFileSync(join(repoRoot, '.github/workflows/ssh-probe-deploy-path.yml'), 'utf8');
const composeHealth = readFileSync(join(repoRoot, 'scripts/compose-health-check.sh'), 'utf8');
const composeFile = readFileSync(join(repoRoot, 'docker-compose.yml'), 'utf8');
const deployCompose = readFileSync(join(repoRoot, 'scripts/deploy-compose.sh'), 'utf8');
const dockerfile = readFileSync(join(repoRoot, 'Dockerfile'), 'utf8');

function countMatches(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

assert.ok(
  countMatches(workflow, 'resolve_target_path() {') >= 2,
  'deploy-vps workflow must define path normalization in both deploy and verify remote scripts',
);

assert.ok(
  countMatches(workflow, 'TARGET_PATH="$(resolve_target_path "$DEPLOY_PATH" || true)"') >= 2,
  'deploy-vps workflow must normalize DEPLOY_PATH in both deploy and verify remote scripts',
);

assert.ok(
  countMatches(workflow, 'bash -l -s') >= 2,
  'deploy-vps workflow must preserve login-shell environment loading in both remote scripts',
);

assert.ok(
  countMatches(workflow, 'echo "📦 Resolved repo path: $TARGET_PATH"') >= 2,
  'deploy-vps workflow must log the resolved repo path for diagnostics in both remote scripts',
);

assert.ok(
  workflow.includes('cd "$TARGET_PATH"') && workflow.includes('bash scripts/verify-deploy.sh --json --expected-sha "$COMMIT_SHA"'),
  'verify remote script must use the resolved TARGET_PATH before deployment verification',
);

assert.ok(
  composeHealth.includes('LOG_TAIL_LINES=80'),
  'compose-health-check must define a default log tail length',
);

assert.ok(
  composeHealth.includes('COMPOSE_FAILURE_DIAGNOSTICS="${COMPOSE_FAILURE_DIAGNOSTICS:-false}"'),
  'compose-health-check must default failure diagnostics to opt-in mode',
);

assert.ok(
  composeHealth.includes('compose logs --tail "$LOG_TAIL_LINES" "$svc"'),
  'compose-health-check must dump recent service logs when health checks fail',
);

assert.ok(
  composeHealth.includes('COMPOSE_FAILURE_DIAGNOSTICS=true'),
  'compose-health-check must explain how to opt in to failure diagnostics',
);

assert.ok(
  composeHealth.includes('label=com.docker.compose.service=${svc}'),
  'compose-health-check must scope fallback container log lookup to the compose service label',
);

assert.ok(
  composeFile.includes('${COMPOSE_RUNTIME_ENV_FILE:-.compose.runtime.env}'),
  'docker-compose must consume the generated runtime env file so compose mode can merge root and x402 env files',
);

assert.ok(
  deployCompose.includes('prepare_runtime_env_file')
    && deployCompose.includes('devio-x402-server/.env')
    && deployCompose.includes('X402_PAYMENT_ADDRESS ADMIN_WALLET BASE_RPC_URL')
    && deployCompose.includes('JWT_SECRET or SESSION_SECRET'),
  'deploy-compose must prepare and validate the merged runtime env before starting containers',
);

assert.ok(
  deployCompose.includes('is_valid_postgres_url()')
    && deployCompose.includes('DATABASE_URL must use postgres:// or postgresql://')
    && !deployCompose.includes('DB-backed routes will be limited'),
  'compose deploy must fail closed when DATABASE_URL is missing or is not a PostgreSQL DSN',
);

assert.ok(
  deployCompose.includes('sources=(".env" "devio-x402-server/.env" ".env.github-actions-runtime" ".compose.runtime.env")'),
  'compose merge must list the preserved host .env, the x402 env, the fresh GitHub Actions runtime env and the composed target in that order',
);

// Membership is not enough: the merge is last-value-wins, so the fresh GitHub Actions
// runtime env must still be listed AFTER the preserved host .env for it to override a
// stale placeholder (e.g. ADMIN_WALLET=your-wallet). The composed target is truncated
// before the merge loop, so its presence in the list cannot resurrect stale values.
{
  const mergeLine = deployCompose.split('\n').find((line) => line.includes('local sources=(')) ?? '';
  const hostIdx = mergeLine.indexOf('".env"');
  const actionsIdx = mergeLine.indexOf('".env.github-actions-runtime"');
  assert.ok(
    hostIdx >= 0 && actionsIdx > hostIdx,
    'fresh GitHub Actions runtime env must override preserved host env values during compose merge',
  );
}

assert.ok(
  workflow.includes('DB-backed agent route is healthy')
    && workflow.includes('database_unavailable')
    && workflow.includes('/api/agents'),
  'deploy verification must reject degraded DB-backed agent responses',
);

assert.ok(
  workflow.includes('is_postgres_url()')
    && workflow.includes('Ignoring invalid DATABASE_URL GitHub secret')
    && workflow.includes('ACTIONS_DATABASE_URL=""')
    && workflow.includes('PRESERVED_DATABASE_URL')
    && workflow.includes('Preserving validated VPS DATABASE_URL from the prior Actions runtime env'),
  'deploy workflow must omit a malformed DATABASE_URL secret so a valid preserved VPS DSN can survive the env merge',
);

assert.ok(
  deployCompose.includes('fallback_key_for_required_env')
    && deployCompose.includes('fallback_key_for_required_env ADMIN_WALLET ADMIN_WALLET_ADDRESS')
    && deployCompose.includes('fallback_key_for_required_env X402_PAYMENT_ADDRESS NEXT_PUBLIC_X402_PAYMENT_ADDRESS')
    && deployCompose.includes('fallback_key_for_required_env BASE_RPC_URL NEXT_PUBLIC_ALCHEMY_RPC_URL'),
  'deploy-compose must map legacy/public env names into canonical server env keys before validation',
);

assert.ok(
  deployCompose.includes('.env.github-actions-runtime')
    && workflow.includes('Preparing non-secret compose runtime env values from GitHub Actions secrets')
    && workflow.includes('write_github_actions_runtime_env "$TARGET_PATH"')
    && workflow.includes('GitHub Actions runtime env file provisioned after sync')
    && workflow.includes('auth_secret_present=false')
    && workflow.includes('is_eth_address()')
    && workflow.includes('ACTIONS_BASE_RPC_URL="https://mainnet.base.org"')
    && workflow.includes('printf \'%s=%s\\n\' "SESSION_SECRET" "$(openssl rand -hex 32)"')
    && workflow.includes('ACTIONS_ADMIN_WALLET_ADDRESS="${{ secrets.ADMIN_WALLET_ADDRESS }}"')
    && workflow.includes('ACTIONS_BASE_RPC_URL="https://base-mainnet.g.alchemy.com/v2/${ACTIONS_ALCHEMY_API_KEY}"')
    && workflow.includes('ACTIONS_DATABASE_URL="${{ secrets.DATABASE_URL }}"')
    && workflow.includes('openssl rand -hex 32'),
  'deploy-vps compose mode must provision a non-committed runtime env file from available GitHub Actions secrets/fallbacks',
);

assert.ok(
  workflow.includes('docker system df')
    && workflow.includes('docker builder prune -af')
    && workflow.includes('docker container prune -f')
    && workflow.includes('docker image prune -af')
    && workflow.includes('docker system prune -af')
    && workflow.includes('docker image inspect "$APP_IMAGE"')
    && workflow.includes('disk_available_kb')
    && workflow.includes('MIN_DOCKER_FREE_KB'),
  'deploy-vps compose mode must reclaim stale Docker cache/layers and verify image presence before compose up on small VPS disks',
);

assert.ok(
  workflow.includes('VPS_SSH_PORT')
    && workflow.includes('SSH_PORT="${VPS_SSH_PORT:-22}"')
    && workflow.includes('VPS_SSH_PORT="${{ secrets.VPS_SSH_PORT }}"')
    && workflow.includes('ssh-keyscan -p "$SSH_PORT"')
    && workflow.includes('-p "$SSH_PORT"')
    && workflow.includes('ConnectTimeout=30'),
  'deploy-vps workflow must support optional VPS_SSH_PORT and apply the same port/timeout to keyscan plus every SSH hop',
);

assert.ok(
  !workflow.includes('ssh -o StrictHostKeyChecking=accept-new')
    && !workflow.includes('${SSH_OPTS} \\')
    && countMatches(workflow, 'ssh "${SSH_OPTS[@]}"') >= 6,
  'deploy-vps workflow must use array-based SSH_OPTS for every SSH hop, including late health checks in fresh run steps',
);

assert.ok(
  sshProbeWorkflow.includes('VPS_SSH_PORT')
    && sshProbeWorkflow.includes('PORT="${VPS_SSH_PORT:-22}"')
    && sshProbeWorkflow.includes('nc -vz -w 10 "$HOST" "$PORT"')
    && sshProbeWorkflow.includes('ssh-keyscan -p "$PORT"')
    && sshProbeWorkflow.includes('-p "$PORT"')
    && sshProbeWorkflow.includes('ConnectTimeout=10'),
  'ssh-probe workflow must diagnose the configured SSH port before attempting remote deploy-path checks',
);

// The root package.json belongs to the Next.js dashboard and the host-side scripts, none
// of which run in this container (see the Dockerfile comment + scripts/container/
// trace-runtime-closure.mjs). Asserting the STRONGER invariant on purpose: the earlier
// check only required the root install to be prod-only, so it could not tell a 1.8 GB
// dead dependency tree from a needed one. A red guard here means somebody reintroduced
// that install without re-deriving the closure -- update this assertion WITH the new
// trace output, never by deleting it.
assert.ok(
  !/^RUN npm ci /m.test(dockerfile)
    && dockerfile.includes('npm --prefix devio-x402-server ci --omit=dev')
    && dockerfile.includes('trace-runtime-closure.mjs')
    && dockerfile.includes('npx --yes --package=prisma')
    && dockerfile.includes('prisma generate --schema devio-x402-server/prisma/schema.prisma')
    && !dockerfile.includes('devio-x402-server/node_modules/.bin/prisma generate'),
  'Dockerfile must not install the root Next.js dependency tree, must generate the Prisma '
  + 'client with an npx-provisioned CLI (never a dev-only local prisma binary) against the '
  + 'x402 schema, and must document the runtime-closure trace that justifies the missing root install',
);

console.log('deploy regression checks passed');
