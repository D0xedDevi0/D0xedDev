import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const doctorPath = join(repoRoot, 'scripts/social-deploy-doctor.ts');
const workflowPath = join(repoRoot, '.github/workflows/deploy-vps.yml');
const doctor = readFileSync(doctorPath, 'utf8');
const workflow = readFileSync(workflowPath, 'utf8');

assert.ok(
  doctor.includes("const repoRoot = resolve(__dirname, '..');"),
  'social deploy doctor must anchor itself to the repo root',
);

assert.ok(
  doctor.includes("join(repoRoot, '.github/workflows/deploy-vps.yml')"),
  'social deploy doctor must inspect the deploy workflow for VPS path resolution',
);

assert.ok(
  doctor.includes("join(repoRoot, 'skills/social-engine/scripts/social-runtime.ts')"),
  'social deploy doctor must inspect the social runtime module',
);

assert.ok(
  doctor.includes("join(repoRoot, 'skills/social-engine/scripts/start-engine.ts')"),
  'social deploy doctor must inspect the social engine entrypoint',
);

assert.ok(
  doctor.includes('resolve_target_path') && doctor.includes('VPS_DEPLOY_PATH'),
  'social deploy doctor must report deploy path resolution details from the workflow',
);

assert.ok(
  doctor.includes('TWITTER_API_KEY') &&
    doctor.includes('X_API_KEY') &&
    doctor.includes('XAI_API_KEY') &&
    doctor.includes('buildLiveWriteApprovalCheck') &&
    doctor.includes('SOCIAL_LIVE_POSTING_APPROVED'),
  'social deploy doctor must check canonical, alias, LLM env readiness, and live-write approval posture',
);

assert.ok(
  doctor.includes('twitter-api-v2') && doctor.includes('runtimeDepsProvidedByImage') && doctor.includes('hostWorkspaceInstallRequired'),
  'social deploy doctor must verify twitter-api-v2 dependency state via lockfile/image-aware checks',
);

assert.ok(
  doctor.includes("['ok', 'warn', 'fail']"),
  'social deploy doctor must emit normalized statuses',
);

assert.ok(
  doctor.includes('console.log(JSON.stringify(report, null, 2));'),
  'social deploy doctor must emit a machine-readable JSON report',
);

assert.ok(
  workflow.includes('resolve_target_path') && workflow.includes('VPS_DEPLOY_PATH'),
  'deploy workflow must still contain target path normalization logic',
);

console.log('social deploy doctor regression checks passed');
