/**
 * Social Engine — Twitter Client
 * Twitter/X API v2 wrapper. Supports DRY_RUN mode for safe testing.
 *
 * Required env vars:
 *   TWITTER_API_KEY, TWITTER_API_SECRET
 *   TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_TOKEN_SECRET
 *   TWITTER_BEARER_TOKEN
 *   SOCIAL_DRY_RUN=true (default: true — set to 'false' to post live)
 */

import { TwitterApi, TweetV2PostTweetResult, TweetV2 } from 'twitter-api-v2';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TweetResult {
  id: string;
  text: string;
  dryRun: boolean;
}

export interface Tweet {
  id: string;
  text: string;
  authorId?: string;
  createdAt?: string;
  conversationId?: string;
  referencedTweets?: any[];
}

// ─── Client factory ───────────────────────────────────────────────────────────

function isDryRun(): boolean {
  return process.env.SOCIAL_DRY_RUN !== 'false';
}

export function getClient(): TwitterApi {
  const apiKey = process.env.TWITTER_API_KEY;
  const apiSecret = process.env.TWITTER_API_SECRET;
  const accessToken = process.env.TWITTER_ACCESS_TOKEN;
  const accessSecret = process.env.TWITTER_ACCESS_TOKEN_SECRET;

  if (!apiKey || !apiSecret || !accessToken || !accessSecret) {
    throw new Error(
      'Twitter credentials missing. Set TWITTER_API_KEY, TWITTER_API_SECRET, TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_TOKEN_SECRET.',
    );
  }

  return new TwitterApi({
    appKey: apiKey,
    appSecret: apiSecret,
    accessToken,
    accessSecret,
  });
}

function getBearerClient(): TwitterApi {
  const bearer = process.env.TWITTER_BEARER_TOKEN;
  if (!bearer) throw new Error('TWITTER_BEARER_TOKEN missing');
  return new TwitterApi(bearer);
}

// ─── Rate limit state ─────────────────────────────────────────────────────────

interface RateLimitState {
  remaining: number;
  resetMs: number;
}

const rateLimits: Map<string, RateLimitState> = new Map();

function updateRateLimit(endpoint: string, remaining: number, resetMs: number): void {
  rateLimits.set(endpoint, { remaining, resetMs });
}

async function checkRateLimit(endpoint: string): Promise<void> {
  const state = rateLimits.get(endpoint);
  if (!state) return;

  if (state.remaining <= 1) {
    const waitMs = Math.max(0, state.resetMs - Date.now()) + 1000;
    if (waitMs > 0) {
      console.log(
        `[twitter-client] Rate limit near for ${endpoint}. Waiting ${Math.ceil(waitMs / 1000)}s...`,
      );
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}

// ─── API functions ────────────────────────────────────────────────────────────

/**
 * Post a new tweet. Returns a TweetResult.
 * In DRY_RUN mode, logs and returns a fake result without posting.
 */
export async function postTweet(text: string): Promise<TweetResult> {
  if (text.length > 4000) {
    throw new Error(`Tweet too long: ${text.length} chars (max 4000)`);
  }

  if (isDryRun()) {
    console.log(`[twitter-client] DRY_RUN — would post tweet:\n  "${text}"`);
    return { id: `dry-${Date.now()}`, text, dryRun: true };
  }

  await checkRateLimit('tweet');
  const client = getClient();
  const result: TweetV2PostTweetResult = await client.v2.tweet(text);

  updateRateLimit('tweet', 99, Date.now() + 15 * 60 * 1000);
  console.log(`[twitter-client] Posted tweet: ${result.data.id}`);
  return { id: result.data.id, text: result.data.text, dryRun: false };
}

/**
 * Reply to an existing tweet.
 */
export async function replyToTweet(tweetId: string, text: string): Promise<TweetResult> {
  if (text.length > 4000) {
    throw new Error(`Reply too long: ${text.length} chars (max 4000)`);
  }

  if (isDryRun()) {
    console.log(
      `[twitter-client] DRY_RUN — would reply to ${tweetId}:\n  "${text}"`,
    );
    return { id: `dry-${Date.now()}`, text, dryRun: true };
  }

  await checkRateLimit('tweet');
  const client = getClient();
  const result: TweetV2PostTweetResult = await client.v2.tweet(text, {
    reply: { in_reply_to_tweet_id: tweetId },
  });

  updateRateLimit('tweet', 99, Date.now() + 15 * 60 * 1000);
  console.log(`[twitter-client] Replied to ${tweetId}: ${result.data.id}`);
  return { id: result.data.id, text: result.data.text, dryRun: false };
}

/**
 * Like a tweet.
 */
export async function likeTweet(tweetId: string): Promise<void> {
  if (isDryRun()) {
    console.log(`[twitter-client] DRY_RUN — would like tweet: ${tweetId}`);
    return;
  }

  await checkRateLimit('like');
  const client = getClient();
  const me = await client.v2.me();
  await client.v2.like(me.data.id, tweetId);
  console.log(`[twitter-client] Liked tweet: ${tweetId}`);
}

/**
 * Retweet a tweet.
 */
export async function retweet(tweetId: string): Promise<void> {
  if (isDryRun()) {
    console.log(`[twitter-client] DRY_RUN — would retweet: ${tweetId}`);
    return;
  }

  await checkRateLimit('retweet');
  const client = getClient();
  const me = await client.v2.me();
  await client.v2.retweet(me.data.id, tweetId);
  console.log(`[twitter-client] Retweeted: ${tweetId}`);
}

/**
 * Search for @mentions since a given tweet ID.
 */
export async function searchMentions(sinceId?: string): Promise<Tweet[]> {
  await checkRateLimit('mentions');
  const bearer = getClient();

  const me = await bearer.v2.me();
  const handle = me.data.username;

  const params: Record<string, string> = {
    query: `@${handle} -is:retweet`,
    max_results: '20',
    'tweet.fields': 'created_at,author_id',
  };
  if (sinceId) params.since_id = sinceId;

  const timeline = await bearer.v2.search(params.query, {
    max_results: 20,
    since_id: sinceId,
    'tweet.fields': ['created_at', 'author_id', 'conversation_id', 'referenced_tweets'],
  });

  updateRateLimit('mentions', timeline.rateLimit?.remaining ?? 99, (timeline.rateLimit?.reset ?? 0) * 1000);

  return (timeline.data?.data ?? []).map((t: TweetV2) => ({
    id: t.id,
    text: t.text,
    authorId: t.author_id,
    createdAt: t.created_at,
    conversationId: t.conversation_id,
    referencedTweets: t.referenced_tweets,
  }));
}

/**
 * Get recent tweets from the authenticated user's timeline.
 */
export async function getTimeline(count = 10): Promise<Tweet[]> {
  await checkRateLimit('timeline');
  const bearer = getClient();

  const me = await bearer.v2.me();
  const timeline = await bearer.v2.userTimeline(me.data.id, {
    max_results: Math.min(count, 100),
    'tweet.fields': ['created_at', 'author_id'],
  });

  updateRateLimit(
    'timeline',
    timeline.rateLimit?.remaining ?? 99,
    (timeline.rateLimit?.reset ?? 0) * 1000,
  );

  return (timeline.data?.data ?? []).map((t: TweetV2) => ({
    id: t.id,
    text: t.text,
    authorId: t.author_id,
    createdAt: t.created_at,
  }));
}

export interface UserProfile {
  id: string;
  username: string;
  description?: string;
}

export async function getTweet(tweetId: string): Promise<Tweet | null> {
  const client = getClient();
  try {
    const t = await client.v2.singleTweet(tweetId, {
      'tweet.fields': ['created_at', 'author_id', 'conversation_id', 'referenced_tweets'],
    });
    if (!t.data) return null;
    return {
      id: t.data.id,
      text: t.data.text,
      authorId: t.data.author_id,
      createdAt: t.data.created_at,
    };
  } catch (e) {
    return null;
  }
}

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const client = getClient();
  try {
    const u = await client.v2.user(userId, { 'user.fields': ['description'] });
    if (!u.data) return null;
    return {
      id: u.data.id,
      username: u.data.username,
      description: u.data.description,
    };
  } catch (e) {
    return null;
  }
}
