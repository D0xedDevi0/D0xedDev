import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseDoctorReport(stdout: string): any {
  const marker = '"tool": "social-deploy-doctor"';
  const markerIndex = stdout.indexOf(marker);
  assert.notEqual(markerIndex, -1, `doctor must emit JSON report; stdout=${stdout}`);
  const jsonStart = stdout.lastIndexOf('{', markerIndex);
  assert.notEqual(jsonStart, -1, `doctor JSON start not found; stdout=${stdout}`);
  return JSON.parse(stdout.slice(jsonStart));
}

function runDoctor(env: Record<string, string | undefined>) {
  const result = spawnSync(
    process.execPath,
    ['--import', 'tsx', 'scripts/social-deploy-doctor.ts', '--strict'],
    {
      cwd: repoRoot,
      env: {
        ...process.env,
        ...env,
        SOCIAL_DRY_RUN: 'false',
        SOCIAL_PLATFORMS_ENABLED: 'twitter',
        VISUAL_ENGINE_ENABLED: 'false',
      },
      encoding: 'utf8',
    },
  );

  const report = parseDoctorReport(result.stdout);
  return { exitCode: result.status ?? 1, report, stderr: result.stderr };
}

const readyLiveEnv = {
  TWITTER_API_KEY: 'test-key',
  TWITTER_API_SECRET: 'test-secret',
  TWITTER_ACCESS_TOKEN: 'test-token',
  TWITTER_ACCESS_SECRET: 'test-access-secret',
  TWITTER_BEARER_TOKEN: 'test-bearer',
  TWITTER_USERNAME: 'D0xedDev',
  TWITTER_USER_ID: '12345',
  OPENROUTER_API_KEY: 'test-openrouter-key',
  XAI_API_KEY: 'test-xai-key',
  OLLAMA_BASE_URL: 'http://127.0.0.1:1',
};

const locked = runDoctor({
  ...readyLiveEnv,
  SOCIAL_LIVE_POSTING_APPROVED: '',
});
assert.notEqual(
  locked.exitCode,
  0,
  'strict live doctor must fail when write creds are ready but SOCIAL_LIVE_POSTING_APPROVED is absent',
);
assert.equal(locked.report.overall, 'fail');
assert.equal(locked.report.checks.liveWriteApproval.status, 'fail');
assert.match(
  locked.report.checks.liveWriteApproval.summary,
  /Live social writes locked/i,
);
assert.ok(
  locked.report.checks.boot.details.blockers.some((blocker: string) =>
    /live social write approval/i.test(blocker),
  ),
  'boot blockers must include the missing live-write approval gate',
);

const approved = runDoctor({
  ...readyLiveEnv,
  SOCIAL_LIVE_POSTING_APPROVED: 'APPROVE EXECUTION',
});
assert.equal(approved.exitCode, 0, approved.stderr);
assert.equal(approved.report.overall, 'ok');
assert.equal(approved.report.checks.liveWriteApproval.status, 'ok');

console.log('social doctor live approval gate checks passed');
