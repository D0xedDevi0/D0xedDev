/**
 * One-shot targeted reply — post a single D0xedDev reply to a specific tweet.
 *
 * Usage:
 *   npx tsx skills/social-engine/scripts/one-shot-targeted-reply.ts <tweetId> [tweetText]
 *
 * If tweetText is omitted the script will attempt to fetch the tweet via the
 * Twitter v2 single-tweet lookup endpoint (requires TWITTER_BEARER_TOKEN).
 *
 * Required env vars:
 *   TWITTER_API_KEY / X_API_KEY
 *   TWITTER_API_SECRET / X_API_SECRET
 *   TWITTER_ACCESS_TOKEN / X_ACCESS_TOKEN
 *   TWITTER_ACCESS_SECRET / X_ACCESS_SECRET
 *   TWITTER_BEARER_TOKEN / X_BEARER_TOKEN      (for tweet lookup + dry-run search)
 *   OPENROUTER_API_KEY                          (for LLM reply generation)
 *
 * Behaviour gates:
 *   SOCIAL_DRY_RUN=false                         — must be explicit to post live
 *   SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION — required for live posting
 */

import { loadRuntimeEnv } from './env-loader.js';

loadRuntimeEnv();

import { generateReply } from './content-generator.js';
import { replyToTweet } from './twitter-client.js';
import { resolveTwitterEnv } from './social-runtime.js';
import { runWithSocialWriterLock } from './social-writer-lock.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function fetchTweetText(tweetId: string): Promise<string | null> {
  const bearer = resolveTwitterEnv().bearerToken;
  if (!bearer) {
    console.warn('[one-shot-reply] No bearer token — cannot auto-fetch tweet text.');
    return null;
  }

  try {
    const { TwitterApi } = await import('twitter-api-v2');
    const client = new TwitterApi(bearer);
    const result = await (client as unknown as {
      v2: {
        singleTweet: (
          id: string,
          opts?: Record<string, unknown>,
        ) => Promise<{ data?: { text?: string } }>;
      };
    }).v2.singleTweet(tweetId, {
      'tweet.fields': ['text', 'author_id', 'created_at'],
    });
    return result?.data?.text ?? null;
  } catch (err) {
    console.warn(`[one-shot-reply] Failed to fetch tweet ${tweetId}: ${(err as Error).message}`);
    return null;
  }
}

function isDryRun(): boolean {
  return process.env.SOCIAL_DRY_RUN !== 'false';
}

function isApproved(): boolean {
  return process.env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION';
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const [, , targetTweetId, ...tweetTextArgs] = process.argv;

if (!targetTweetId || !/^\d+$/.test(targetTweetId)) {
  console.error('[one-shot-reply] Usage: npx tsx one-shot-targeted-reply.ts <tweetId> [tweetText...]');
  process.exit(1);
}

(async () => {
  let tweetText = tweetTextArgs.join(' ').trim();

  if (!tweetText) {
    console.log(`[one-shot-reply] No tweet text supplied — fetching tweet ${targetTweetId}...`);
    tweetText = (await fetchTweetText(targetTweetId)) ?? '';
  }

  if (!tweetText) {
    console.error('[one-shot-reply] Could not determine tweet text. Pass it as the second argument or set TWITTER_BEARER_TOKEN.');
    process.exit(1);
  }

  console.log(`[one-shot-reply] Tweet text: "${tweetText}"`);
  console.log(`[one-shot-reply] Target tweet ID: ${targetTweetId}`);
  console.log(`[one-shot-reply] Mode: ${isDryRun() ? 'DRY_RUN' : 'LIVE'}${!isDryRun() && !isApproved() ? ' (will fail — approval missing)' : ''}`);

  console.log('[one-shot-reply] Generating D0xedDev reply...');
  const replyText = await generateReply(tweetText, undefined, { maxAttempts: 2 });

  if (!replyText) {
    console.error('[one-shot-reply] Content generator returned null — content filter blocked or LLM failed.');
    process.exit(1);
  }

  console.log(`[one-shot-reply] Generated reply: "${replyText}"`);

  if (isDryRun()) {
    console.log('[one-shot-reply] DRY_RUN=true — no reply posted. Set SOCIAL_DRY_RUN=false and SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION to go live.');
    process.exit(0);
  }

  if (!isApproved()) {
    console.error('[one-shot-reply] SOCIAL_LIVE_POSTING_APPROVED must be set to exactly "APPROVE EXECUTION" to post live.');
    process.exit(1);
  }

  const result = await runWithSocialWriterLock(() =>
    replyToTweet(targetTweetId, replyText),
  );
  console.log(`[one-shot-reply] Reply posted! Tweet ID: ${result.id}`);
  console.log(`[one-shot-reply] View at: https://x.com/i/status/${result.id}`);
})().catch((err) => {
  console.error('[one-shot-reply] Fatal error:', err);
  process.exit(1);
});
