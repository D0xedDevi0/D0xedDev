import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const doctorPath = join(repoRoot, 'scripts/social-deploy-doctor.ts');
const deployComposePath = join(repoRoot, 'scripts/deploy-compose.sh');
const packageJsonPath = join(repoRoot, 'package.json');
const workflowPath = join(repoRoot, '.github/workflows/deploy-vps.yml');

const doctor = readFileSync(doctorPath, 'utf8');
const deployCompose = readFileSync(deployComposePath, 'utf8');
const workflow = readFileSync(workflowPath, 'utf8');
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
  scripts?: Record<string, string>;
};

assert.equal(
  packageJson.scripts?.['social:doctor'],
  'npx tsx scripts/social-deploy-doctor.ts',
  'package.json must expose a social:doctor script',
);

assert.equal(
  packageJson.scripts?.['social:doctor:strict'],
  'npx tsx scripts/social-deploy-doctor.ts --strict',
  'package.json must expose a strict social doctor script',
);

assert.ok(
  doctor.includes("const strictMode = process.argv.includes('--strict');"),
  'social deploy doctor must support --strict mode',
);

assert.ok(
  doctor.includes('overall:'),
  'social deploy doctor must emit an overall status',
);

assert.ok(
  doctor.includes('process.exit(overall === \"fail\" || (strictMode && overall !== \"ok\") ? 1 : 0);'),
  'social deploy doctor must fail in strict mode on warn/fail and fail normally on fail',
);

assert.ok(
  doctor.includes('package-lock.json'),
  'social deploy doctor must inspect lockfile state for dependency readiness',
);

assert.ok(
  doctor.includes('runtimeDepsProvidedByImage') && doctor.includes('hostWorkspaceInstallRequired'),
  'social deploy doctor must distinguish image-provided deps from host-workspace installs',
);

assert.ok(
  !doctor.includes('npm ls twitter-api-v2 --depth=0'),
  'social deploy doctor must not rely on npm ls for root dependency readiness in compose mode',
);

assert.ok(
  deployCompose.includes('== Phase 2: Social deploy doctor =='),
  'deploy-compose must add a dedicated social deploy doctor phase',
);

assert.ok(
  deployCompose.includes('npx tsx scripts/social-deploy-doctor.ts --strict'),
  'deploy-compose must run the social deploy doctor in strict mode before pulling the immutable app image',
);

assert.ok(
  deployCompose.includes('== Phase 3: Compose image availability ==') &&
    deployCompose.includes('== Phase 4: Compose up -d ==') &&
    deployCompose.includes('compose up -d --no-build --pull never'),
  'deploy-compose must verify immutable image availability before bringing the app-plane up without rebuilding',
);

assert.ok(
  workflow.includes('deploy_path_input: ${{ steps.run-deploy.outputs.deploy_path_input }}') &&
    workflow.includes('resolved_target_path: ${{ steps.run-deploy.outputs.resolved_target_path }}'),
  'deploy job must expose raw deploy path input and resolved target path outputs',
);

assert.ok(
  workflow.includes('verify_path_input: ${{ steps.verify.outputs.deploy_path_input }}') &&
    workflow.includes('verify_resolved_target_path: ${{ steps.verify.outputs.resolved_target_path }}'),
  'verify job must expose raw deploy path input and resolved target path outputs',
);

assert.ok(
  workflow.includes('__DEPLOY_INPUT_PATH__=') && workflow.includes('__RESOLVED_TARGET_PATH__='),
  'workflow must emit explicit marker lines for raw and resolved paths',
);

assert.ok(
  workflow.includes('| Raw Deploy Path | ${{ needs.deploy.outputs.deploy_path_input }} |') &&
    workflow.includes('| Resolved Target Path | ${{ needs.deploy.outputs.resolved_target_path }} |'),
  'deployment summaries must surface raw deploy path and resolved target path',
);

assert.ok(
  workflow.includes('if [[ "$USE_COMPOSE" == "true" ]]; then') &&
    workflow.includes('echo "deploy_mode=compose" >> "$GITHUB_OUTPUT"') &&
    workflow.includes('echo "deploy_mode=legacy" >> "$GITHUB_OUTPUT"'),
  'deploy workflow must derive deploy_mode from USE_COMPOSE instead of fragile log phase numbers',
);

assert.ok(
  !workflow.includes('grep -q "== Phase 2: Compose build =="'),
  'deploy workflow must not key compose mode off the old Phase 2 log line',
);

console.log('social doctor integration checks passed');
