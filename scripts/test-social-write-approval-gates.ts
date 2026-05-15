import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const files = {
  twitterClient: readFileSync(
    join(repoRoot, 'skills/social-engine/scripts/twitter-client.ts'),
    'utf8',
  ),
  mentionMonitor: readFileSync(
    join(repoRoot, 'skills/social-engine/scripts/mention-monitor.ts'),
    'utf8',
  ),
  scheduler: readFileSync(
    join(repoRoot, 'skills/social-engine/scripts/scheduler.ts'),
    'utf8',
  ),
  platformRouter: readFileSync(
    join(repoRoot, 'skills/social-engine/scripts/platform-router.ts'),
    'utf8',
  ),
  adminPostClient: readFileSync(
    join(repoRoot, 'app/api/admin/social/queue/post/twitter-post-client.ts'),
    'utf8',
  ),
};

const approvalLiteral = "SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION'";
const approvalLiteralDouble = 'SOCIAL_LIVE_POSTING_APPROVED === "APPROVE EXECUTION"';

assert.ok(
  files.twitterClient.includes('function liveWriteApproved') &&
    (files.twitterClient.includes(approvalLiteral) || files.twitterClient.includes(approvalLiteralDouble)),
  'twitter-client must centralize a hard SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION write gate',
);
assert.ok(
  files.twitterClient.includes('Live X/Twitter posting is locked') &&
    files.twitterClient.includes('throw new Error'),
  'twitter-client must throw before any live tweet/reply when approval is absent',
);
assert.ok(
  files.twitterClient.indexOf('assertLiveWriteApproved') < files.twitterClient.indexOf('const client = await getClient();'),
  'twitter-client must assert approval before constructing live write client',
);
assert.ok(
  files.adminPostClient.includes('function liveWriteApproved') &&
    (files.adminPostClient.includes(approvalLiteral) || files.adminPostClient.includes(approvalLiteralDouble)),
  'admin queue post client must also enforce the hard live-write approval gate',
);
assert.ok(
  files.mentionMonitor.includes('killSwitch.isKilled()') &&
    files.mentionMonitor.includes('Kill switch is active'),
  'mention monitor must respect the kill switch before generating/posting replies',
);
assert.ok(
  files.mentionMonitor.includes('circuitBreaker.isTripped()') &&
    files.mentionMonitor.includes('Circuit breaker is tripped'),
  'mention monitor must respect the circuit breaker before generating/posting replies',
);
assert.ok(
  files.scheduler.includes('SOCIAL_LIVE_POSTING_APPROVED') ||
    files.platformRouter.includes('SOCIAL_LIVE_POSTING_APPROVED') ||
    files.twitterClient.includes('SOCIAL_LIVE_POSTING_APPROVED'),
  'scheduled posting path must be covered by the same hard live approval gate',
);

console.log('social write approval gate checks passed');
