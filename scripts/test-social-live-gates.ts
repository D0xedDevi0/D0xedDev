import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import {
  canStartLivePosting,
  canStartListenerOnly,
  getSocialRuntimeDiagnostics,
} from '../skills/social-engine/scripts/social-runtime.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const socialEnginePath = join(repoRoot, 'skills/social-engine/scripts/social-engine.ts');
const mentionMonitorPath = join(repoRoot, 'skills/social-engine/scripts/mention-monitor.ts');

const socialEngine = readFileSync(socialEnginePath, 'utf8');
const mentionMonitor = readFileSync(mentionMonitorPath, 'utf8');

const readOnlyEnv = {
  SOCIAL_DRY_RUN: 'false',
  SOCIAL_PLATFORMS_ENABLED: 'twitter',
  TWITTER_BEARER_TOKEN: 'bearer',
  TWITTER_USERNAME: 'D0xedDevi0',
};
const readOnlyDiagnostics = getSocialRuntimeDiagnostics(readOnlyEnv, {
  twitterDependencyAvailable: true,
});
assert.equal(canStartListenerOnly(readOnlyDiagnostics), true);
assert.equal(canStartLivePosting(readOnlyDiagnostics), false);

const fullWriteEnv = {
  ...readOnlyEnv,
  TWITTER_API_KEY: 'key',
  TWITTER_API_SECRET: 'secret',
  TWITTER_ACCESS_TOKEN: 'token',
  TWITTER_ACCESS_SECRET: 'secret',
};
const writeDiagnosticsWithoutApproval = getSocialRuntimeDiagnostics(fullWriteEnv, {
  twitterDependencyAvailable: true,
});
assert.equal(canStartListenerOnly(writeDiagnosticsWithoutApproval), true);
assert.equal(canStartLivePosting(writeDiagnosticsWithoutApproval), false);

const writeDiagnostics = getSocialRuntimeDiagnostics(
  {
    ...fullWriteEnv,
    SOCIAL_LIVE_POSTING_APPROVED: 'APPROVE EXECUTION',
  },
  { twitterDependencyAvailable: true },
);
assert.equal(canStartListenerOnly(writeDiagnostics), true);
assert.equal(canStartLivePosting(writeDiagnostics), true);

const missingReadDiagnostics = getSocialRuntimeDiagnostics(
  {
    SOCIAL_DRY_RUN: 'false',
    SOCIAL_PLATFORMS_ENABLED: 'twitter',
    TWITTER_USERNAME: 'D0xedDevi0',
  },
  { twitterDependencyAvailable: true },
);
assert.equal(canStartListenerOnly(missingReadDiagnostics), false);
assert.equal(canStartLivePosting(missingReadDiagnostics), false);

assert.ok(
  socialEngine.includes('SOCIAL_LISTENER_ONLY') && socialEngine.includes('canStartListenerOnly'),
  'social engine must support listener-only startup readiness',
);
assert.ok(
  socialEngine.includes('LIVE LISTENER ONLY (no posts)'),
  'social engine banner must clearly distinguish listener-only from live posting',
);
assert.equal(socialEngine.includes('SOCIAL_LISTENER_ONLY'), true);
assert.equal(socialEngine.includes('!listenerOnly && process.env.SOCIAL_INITIAL_POST_ON_START'), true);
assert.equal(socialEngine.includes('Scheduler disabled by SOCIAL_LISTENER_ONLY=true'), true);
assert.ok(
  /SOCIAL_LISTENER_ONLY\s*===\s*["']true["']/.test(mentionMonitor) &&
    mentionMonitor.includes("listener_only_no_auto_reply") &&
    mentionMonitor.includes("continue;") &&
    mentionMonitor.includes("replyToTweet"),
  'mention monitor must escalate/log instead of auto-replying in listener-only mode',
);
assert.ok(
  /SOCIAL_REPLY_TO_EXISTING_BACKLOG\s*!==\s*["']true["']/.test(mentionMonitor),
  'mention monitor must keep backlog replay disabled by default',
);

console.log('social live gate checks passed');
