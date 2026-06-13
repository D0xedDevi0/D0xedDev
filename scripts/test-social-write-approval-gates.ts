import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isLiveSocialWriteApprovedForScope,
} from '../skills/social-engine/scripts/live-write-approval.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath: string) => readFileSync(join(repoRoot, relativePath), 'utf8');

const files = {
  helper: read('skills/social-engine/scripts/live-write-approval.ts'),
  twitterClient: read('skills/social-engine/scripts/twitter-client.ts'),
  mentionMonitor: read('skills/social-engine/scripts/mention-monitor.ts'),
  scheduler: read('skills/social-engine/scripts/scheduler.ts'),
  platformRouter: read('skills/social-engine/scripts/platform-router.ts'),
  adminPostClient: read('app/api/admin/social/queue/post/twitter-post-client.ts'),
  farcasterAdapter: read('skills/social-engine/scripts/farcaster-adapter.ts'),
  moltbookAdapter: read('skills/social-engine/scripts/moltbook-adapter.ts'),
  postTweetSimple: read('scripts/post-tweet-simple.mts'),
  postTweet: read('scripts/post-tweet.mts'),
  xTakeover: read('scripts/x-takeover.mts'),
  xTakeoverRetry: read('scripts/x-takeover-retry.mts'),
  postAgentFiUpdates: read('scripts/post-agentfi-updates.mjs'),
  linkMoltbook: read('scripts/link-moltbook.ts'),
};

const approvalSingle = "SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION'";
const approvalDouble = 'SOCIAL_LIVE_POSTING_APPROVED === "APPROVE EXECUTION"';

function includesApprovalLiteral(source: string): boolean {
  return source.includes(approvalSingle) || source.includes(approvalDouble);
}

function assertBefore(
  source: string,
  guardNeedle: string,
  writeNeedle: string,
  message: string,
): void {
  const guardIndex = source.indexOf(guardNeedle);
  const writeIndex = source.indexOf(writeNeedle);
  assert.notEqual(guardIndex, -1, `${message}: missing ${guardNeedle}`);
  assert.notEqual(writeIndex, -1, `${message}: missing ${writeNeedle}`);
  assert.ok(guardIndex < writeIndex, `${message}: approval guard must appear before write surface`);
}

assert.ok(
  files.helper.includes('isLiveWriteApproved') &&
    files.helper.includes('assertLiveWriteApproved') &&
    files.helper.includes('assertLiveWriteApprovedUnlessDryRun') &&
    includesApprovalLiteral(files.helper) &&
    files.helper.includes('throw new Error'),
  'shared live-write approval helper must enforce SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION',
);

for (const [name, source] of Object.entries({
  twitterClient: files.twitterClient,
  farcasterAdapter: files.farcasterAdapter,
  moltbookAdapter: files.moltbookAdapter,
})) {
  assert.ok(
    source.includes('assertLiveWriteApprovedUnlessDryRun') &&
      source.includes('live-write-approval'),
    `${name} must use the shared live-write approval helper`,
  );
}

assertBefore(
  files.twitterClient,
  "assertLiveWriteApprovedUnlessDryRun('tweet'",
  'const client = await getClient();',
  'twitter postTweet',
);
assertBefore(
  files.twitterClient,
  "assertLiveWriteApprovedUnlessDryRun('reply'",
  'const result = await client.v2.tweet(text, {',
  'twitter replyToTweet',
);
assertBefore(
  files.twitterClient,
  "assertLiveWriteApprovedUnlessDryRun('like'",
  'await client.v2.like',
  'twitter likeTweet',
);
assertBefore(
  files.twitterClient,
  "assertLiveWriteApprovedUnlessDryRun('retweet'",
  'await client.v2.retweet',
  'twitter retweet',
);

assert.ok(
  files.adminPostClient.includes('function liveWriteApproved') &&
    includesApprovalLiteral(files.adminPostClient),
  'admin queue post client must also enforce the hard live-write approval gate',
);
assertBefore(
  files.adminPostClient,
  'assertLiveWriteApproved();',
  'const client = await getClient();',
  'admin queue post client',
);

assertBefore(
  files.farcasterAdapter,
  "'farcaster cast'",
  'fetch(`${this.baseUrl}/cast`',
  'Farcaster postCast',
);
assertBefore(
  files.farcasterAdapter,
  'assertLiveWriteApprovedUnlessDryRun(`farcaster ${type}`',
  'fetch(`${this.baseUrl}/reaction`',
  'Farcaster reactToCast',
);
assertBefore(
  files.moltbookAdapter,
  "'moltbook post'",
  'fetch(`${this.apiUrl}/posts`',
  'Moltbook createPost',
);
assertBefore(
  files.moltbookAdapter,
  'assertLiveWriteApprovedUnlessDryRun(`moltbook ${type}`',
  'fetch(`${this.apiUrl}/posts/${postId}/engage`',
  'Moltbook engagePost',
);

for (const [name, source] of Object.entries({
  postTweetSimple: files.postTweetSimple,
  postTweet: files.postTweet,
  xTakeover: files.xTakeover,
  xTakeoverRetry: files.xTakeoverRetry,
  postAgentFiUpdates: files.postAgentFiUpdates,
  linkMoltbook: files.linkMoltbook,
})) {
  assert.ok(
    source.includes('assertLiveWriteApproved') && includesApprovalLiteral(source),
    `${name} must have an explicit approval gate for direct live social writes`,
  );
}

assertBefore(files.postTweetSimple, 'assertLiveWriteApproved', 'new TwitterApi', 'post-tweet-simple');
assertBefore(files.postTweet, 'assertLiveWriteApproved', 'new TwitterApi', 'post-tweet');
assertBefore(files.xTakeover, 'assertLiveWriteApproved', 'new TwitterApi', 'x-takeover');
assertBefore(files.xTakeoverRetry, 'assertLiveWriteApproved', 'new TwitterApi', 'x-takeover-retry');
assertBefore(files.postAgentFiUpdates, "assertLiveWriteApproved('X thread')", 'await import(\'twitter-api-v2\')', 'post-agentfi X thread');
assertBefore(files.postAgentFiUpdates, "assertLiveWriteApproved('Discord post')", 'await fetchJson(webhook', 'post-agentfi Discord webhook');
assertBefore(files.postAgentFiUpdates, "assertLiveWriteApproved('Discord post')", 'https://discord.com/api/v10/channels/', 'post-agentfi Discord bot');
assertBefore(files.postAgentFiUpdates, "assertLiveWriteApproved('Telegram post')", 'https://api.telegram.org/bot', 'post-agentfi Telegram');
assertBefore(files.linkMoltbook, 'assertLiveWriteApproved', 'https://moltbook.com/api/v1/agents/setup-owner-email', 'link-moltbook account setup');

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
  files.helper.includes('SOCIAL_LIVE_POSTING_APPROVED') &&
    files.twitterClient.includes('assertLiveWriteApprovedUnlessDryRun'),
  'scheduled posting path must be covered by the canonical Twitter client live approval gate',
);
assert.ok(
  files.helper.includes('SOCIAL_AUTONOMOUS_ROUTINE_POSTING') &&
    files.helper.includes("scope === 'scheduled-routine-post'") &&
    files.helper.includes('isLiveSocialWriteApprovedForScope'),
  'shared live-write approval helper must expose scoped autonomous routine posting approval',
);
assert.ok(
  files.scheduler.includes("approvalScope: 'scheduled-routine-post'") &&
    files.platformRouter.includes('approvalScope?:') &&
    files.platformRouter.includes('postTweet(adapted, {') &&
    files.platformRouter.includes('approvalScope: options?.approvalScope'),
  'scheduler must pass scheduled-routine-post scope through PlatformRouter to canonical publish adapters',
);
assert.ok(
  files.twitterClient.includes('options.approvalScope') &&
    files.farcasterAdapter.includes('options?.approvalScope') &&
    files.moltbookAdapter.includes('options?.approvalScope'),
  'scheduled routine approval scope must be accepted by original post adapters only',
);
assert.ok(
  files.twitterClient.includes("assertLiveWriteApprovedUnlessDryRun('reply', isDryRun())") &&
    files.twitterClient.includes("assertLiveWriteApprovedUnlessDryRun('like', isDryRun())") &&
    files.twitterClient.includes("assertLiveWriteApprovedUnlessDryRun('retweet', isDryRun())") &&
    files.farcasterAdapter.includes('assertLiveWriteApprovedUnlessDryRun(`farcaster ${type}`, this.dryRun)') &&
    files.moltbookAdapter.includes('assertLiveWriteApprovedUnlessDryRun(`moltbook ${type}`, this.dryRun)'),
  'reply/like/retweet/engagement actions must remain on the hard live approval gate',
);

const originalLiveApproval = process.env.SOCIAL_LIVE_POSTING_APPROVED;
const originalAutonomousRoutine = process.env.SOCIAL_AUTONOMOUS_ROUTINE_POSTING;
try {
  delete process.env.SOCIAL_LIVE_POSTING_APPROVED;
  delete process.env.SOCIAL_AUTONOMOUS_ROUTINE_POSTING;
  assert.equal(isLiveSocialWriteApprovedForScope('manual'), false);
  assert.equal(isLiveSocialWriteApprovedForScope('scheduled-routine-post'), false);

  process.env.SOCIAL_AUTONOMOUS_ROUTINE_POSTING = 'true';
  assert.equal(
    isLiveSocialWriteApprovedForScope('scheduled-routine-post'),
    true,
    'autonomous routine flag should approve scheduled routine posts',
  );
  assert.equal(
    isLiveSocialWriteApprovedForScope('manual'),
    false,
    'autonomous routine flag must not approve manual/admin writes',
  );

  process.env.SOCIAL_LIVE_POSTING_APPROVED = 'APPROVE EXECUTION';
  assert.equal(isLiveSocialWriteApprovedForScope('manual'), true);
} finally {
  if (originalLiveApproval === undefined) {
    delete process.env.SOCIAL_LIVE_POSTING_APPROVED;
  } else {
    process.env.SOCIAL_LIVE_POSTING_APPROVED = originalLiveApproval;
  }
  if (originalAutonomousRoutine === undefined) {
    delete process.env.SOCIAL_AUTONOMOUS_ROUTINE_POSTING;
  } else {
    process.env.SOCIAL_AUTONOMOUS_ROUTINE_POSTING = originalAutonomousRoutine;
  }
}

console.log('social write approval gate checks passed');
