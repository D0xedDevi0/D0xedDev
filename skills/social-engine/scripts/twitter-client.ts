/**
 * Social Engine — Twitter Client
 * Twitter/X API v2 wrapper. Supports DRY_RUN mode for safe testing.
 *
 * Supported env vars:
 *   Canonical: TWITTER_API_KEY, TWITTER_API_SECRET,
 *              TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_SECRET,
 *              TWITTER_BEARER_TOKEN, TWITTER_USER_ID, TWITTER_USERNAME
 *   Aliases:   X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN,
 *              X_ACCESS_SECRET, X_ACCESS_TOKEN_SECRET,
 *              X_BEARER_TOKEN, X_USER_ID, X_USERNAME
 */

import { resolveTwitterEnv } from './social-runtime.js';
import {
  assertLiveWriteApprovedUnlessDryRun,
  type LiveSocialWriteApprovalScope,
} from './live-write-approval.js';
import {
  uploadVisualMediaToX,
  type VisualMediaUploadSource,
} from './twitter-media-upload.js';
import type { TwitterApi } from 'twitter-api-v2';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileP = promisify(execFile);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TweetResult {
  id: string;
  text: string;
  dryRun: boolean;
}

export type TweetMediaType = 'photo' | 'video' | 'animated_gif' | 'unknown';

export interface TweetMediaAttachment {
  mediaKey: string;
  type: TweetMediaType;
  url?: string;
  previewImageUrl?: string;
  altText?: string;
  durationMs?: number;
}

export interface Tweet {
  id: string;
  text: string;
  authorId?: string;
  authorUsername?: string;
  createdAt?: string;
  conversationId?: string;
  referencedTweetIds?: string[];
  media?: TweetMediaAttachment[];
}

export interface TweetPerformanceMetrics {
  tweetId: string;
  impressions: number;
  likes: number;
  shares: number;
  replies: number;
}

export interface TwitterIdentity {
  userId?: string;
  username?: string;
}

interface TweetV2Like {
  id: string;
  text: string;
  author_id?: string;
  created_at?: string;
  conversation_id?: string;
  referenced_tweets?: Array<{ id?: string; type?: string }>;
  attachments?: { media_keys?: string[] };
  public_metrics?: {
    impression_count?: number;
    like_count?: number;
    retweet_count?: number;
    reply_count?: number;
  };
}

interface MediaV2Like {
  media_key: string;
  type?: string;
  url?: string;
  preview_image_url?: string;
  alt_text?: string;
  duration_ms?: number;
}

interface TweetV2PostTweetResultLike {
  data: {
    id: string;
    text: string;
  };
}

interface TwitterApiLike {
  v2: {
    tweet: (
      text: string,
      options?: {
        reply?: { in_reply_to_tweet_id: string };
        media?: { media_ids: string[] };
      },
    ) => Promise<TweetV2PostTweetResultLike>;
    post: <T = unknown>(
      resource: string,
      body: Record<string, unknown>,
    ) => Promise<T>;
    get: <T = unknown>(
      resource: string,
      query?: Record<string, unknown>,
    ) => Promise<T>;
    me: () => Promise<{ data: { id: string; username: string } }>;
    like: (userId: string, tweetId: string) => Promise<unknown>;
    retweet: (userId: string, tweetId: string) => Promise<unknown>;
    search: (
      query: string,
      options?: Record<string, unknown>,
    ) => Promise<{
      data?: {
        data?: TweetV2Like[];
        includes?: {
          users?: Array<{ id: string; username?: string }>;
          media?: MediaV2Like[];
        };
      };
      rateLimit?: { remaining?: number; reset?: number };
    }>;
    userTimeline: (
      userId: string,
      options?: Record<string, unknown>,
    ) => Promise<{
      data?: { data?: TweetV2Like[] };
      rateLimit?: { remaining?: number; reset?: number };
    }>;
  };
}

type TwitterApiConstructor = new (config: unknown) => TwitterApiLike;

// ─── Client factory ───────────────────────────────────────────────────────────

function isDryRun(): boolean {
  return process.env.SOCIAL_DRY_RUN !== 'false';
}

let twitterApiCtorPromise: Promise<TwitterApiConstructor> | null = null;

async function getTwitterApiConstructor(): Promise<TwitterApiConstructor> {
  if (!twitterApiCtorPromise) {
    twitterApiCtorPromise = import('twitter-api-v2')
      .then((mod) => mod.TwitterApi as unknown as TwitterApiConstructor)
      .catch((err) => {
        twitterApiCtorPromise = null;
        throw new Error(
          `twitter-api-v2 dependency unavailable: ${(err as Error).message}. Run npm install in the deploy workspace.`,
        );
      });
  }

  return twitterApiCtorPromise;
}

async function getClient(): Promise<TwitterApiLike> {
  const twitter = resolveTwitterEnv();
  const apiKey = twitter.apiKey;
  const apiSecret = twitter.apiSecret;
  const accessToken = twitter.accessToken;
  const accessSecret = twitter.accessSecret;

  if (!apiKey || !apiSecret || !accessToken || !accessSecret) {
    throw new Error(
      'Twitter credentials missing. Set TWITTER_API_KEY/TWITTER_API_SECRET/TWITTER_ACCESS_TOKEN/TWITTER_ACCESS_SECRET or the matching X_* aliases.',
    );
  }

  const TwitterApi = await getTwitterApiConstructor();
  return new TwitterApi({
    appKey: apiKey,
    appSecret: apiSecret,
    accessToken,
    accessSecret,
  });
}

async function getBearerClient(): Promise<TwitterApiLike> {
  const bearer = resolveTwitterEnv().bearerToken;
  if (!bearer) {
    throw new Error('TWITTER_BEARER_TOKEN missing (or X_BEARER_TOKEN alias)');
  }
  const TwitterApi = await getTwitterApiConstructor();
  return new TwitterApi(bearer);
}

function getConfiguredIdentity(): TwitterIdentity {
  const twitter = resolveTwitterEnv();
  return {
    userId: twitter.userId,
    username: twitter.username,
  };
}

function normalizeTweetMediaType(type: string | undefined): TweetMediaType {
  if (type === 'photo' || type === 'video' || type === 'animated_gif') {
    return type;
  }
  return 'unknown';
}

export function buildMediaMap(
  media:
    | Array<{
        media_key: string;
        type?: string;
        url?: string;
        preview_image_url?: string;
        alt_text?: string;
        duration_ms?: number;
      }>
    | undefined,
): Map<string, TweetMediaAttachment> {
  return new Map(
    (media ?? [])
      .filter((item) => item.media_key)
      .map((item) => [
        item.media_key,
        {
          mediaKey: item.media_key,
          type: normalizeTweetMediaType(item.type),
          url: item.url,
          previewImageUrl: item.preview_image_url,
          altText: item.alt_text,
          durationMs: item.duration_ms,
        },
      ] as const),
  );
}

export function mapTweetMedia(
  tweet: { attachments?: { media_keys?: string[] } },
  mediaByKey: Map<string, TweetMediaAttachment>,
): TweetMediaAttachment[] | undefined {
  const keys = tweet.attachments?.media_keys ?? [];
  const attachments = keys
    .map((key) => mediaByKey.get(key))
    .filter((item): item is TweetMediaAttachment => Boolean(item));
  return attachments.length > 0 ? attachments : undefined;
}

export async function resolveTwitterIdentity(): Promise<TwitterIdentity> {
  const configured = getConfiguredIdentity();
  if (configured.userId && configured.username) {
    return configured;
  }

  try {
    const bearer = await getBearerClient();
    const me = await bearer.v2.me();
    return {
      userId: configured.userId ?? me.data.id,
      username: configured.username ?? me.data.username,
    };
  } catch {
    return configured;
  }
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
 * Post a plain-text tweet through xcli (X's internal web API, cookie-authenticated)
 * — the credit-free route. Any failure is caught upstream and falls back to the
 * official API. Reads the xcli binary from XCLI_BIN (default /opt/data/.local/bin/xcli).
 * Returns the new tweet id string.
 */
async function postViaXcli(text: string): Promise<string> {
  const xcliBin = process.env.XCLI_BIN || '/opt/data/.local/bin/xcli';
  const { stdout } = await execFileP(xcliBin, ['post', text], { timeout: 90_000 });
  const lastJson = stdout
    .split('\n')
    .filter((l) => l.trim().startsWith('{'))
    .pop();
  if (!lastJson) {
    throw new Error(`xcli post: no JSON in output: ${stdout.slice(0, 200)}`);
  }
  const parsed = JSON.parse(lastJson);
  const id = parsed?.data?.id;
  if (!id) {
    throw new Error(`xcli post: no tweet id (${JSON.stringify(parsed).slice(0, 200)})`);
  }
  return String(id);
}

/**
 * Post a new tweet. Returns a TweetResult.
 * In DRY_RUN mode, logs and returns a fake result without posting.
 */
export interface PostTweetOptions {
  approvalScope?: LiveSocialWriteApprovalScope;
  /** Visual media receipt source to upload and attach to the tweet (LIVE only). */
  visualMedia?: VisualMediaUploadSource;
}

export async function postTweet(
  text: string,
  options: PostTweetOptions = {},
): Promise<TweetResult> {
  if (text.length > 280) {
    throw new Error(`Tweet too long: ${text.length} chars (max 280)`);
  }

  if (isDryRun()) {
    console.log(`[twitter-client] DRY_RUN — would post tweet:\n  "${text}"`);
    if (options.visualMedia) {
      console.log(
        `[twitter-client] DRY_RUN — would upload + attach visual media (${options.visualMedia.localPath ?? options.visualMedia.url ?? 'unknown'})`,
      );
    }
    return { id: `dry-${Date.now()}`, text, dryRun: true };
  }

  assertLiveWriteApprovedUnlessDryRun('tweet', isDryRun(), options.approvalScope);

  await checkRateLimit('tweet');
  const client = await getClient();

  // Upload + attach visual media when supplied. If upload fails we post the
  // text-only tweet rather than blocking the post entirely (visual is additive).
  let mediaIds: string[] | undefined;
  if (options.visualMedia) {
    try {
      const upload = await uploadVisualMediaToX(
        client as unknown as TwitterApi,
        options.visualMedia,
      );
      mediaIds = [upload.mediaId];
      console.log(
        `[twitter-client] Uploaded visual media -> media_id ${upload.mediaId}`,
      );
    } catch (err) {
      console.warn(
        `[twitter-client] Visual media upload failed; posting text-only: ${(err as Error).message}`,
      );
    }
  }

  const tweetPayload: { media?: { media_ids: string[] } } = {};
  if (mediaIds && mediaIds.length > 0) tweetPayload.media = { media_ids: mediaIds };

  // CREDIT-FREE dispatch: route plain-text posts (no attached media) through xcli
  // (X internal web API, cookie-auth, zero official credits) when SOCIAL_POST_VIA_XCLI=true.
  // Any failure falls back to the official API below so the engine never breaks.
  if (!mediaIds && process.env.SOCIAL_POST_VIA_XCLI === 'true') {
    try {
      const xcliId = await postViaXcli(text);
      updateRateLimit('tweet', 99, Date.now() + 15 * 60 * 1000);
      console.log(`[twitter-client] Posted via xcli (credit-free): ${xcliId}`);
      return { id: xcliId, text, dryRun: false };
    } catch (err) {
      console.warn(
        `[twitter-client] xcli post failed; falling back to official API: ${(err as Error).message}`,
      );
    }
  }

  const result = await client.v2.tweet(text, tweetPayload as never);

  updateRateLimit('tweet', 99, Date.now() + 15 * 60 * 1000);
  console.log(`[twitter-client] Posted tweet: ${result.data.id}`);
  return { id: result.data.id, text: result.data.text, dryRun: false };
}

/**
 * Reply to an existing tweet.
 */
export async function replyToTweet(tweetId: string, text: string): Promise<TweetResult> {
  if (text.length > 280) {
    throw new Error(`Reply too long: ${text.length} chars (max 280)`);
  }

  if (isDryRun()) {
    console.log(
      `[twitter-client] DRY_RUN — would reply to ${tweetId}:\n  "${text}"`,
    );
    return { id: `dry-${Date.now()}`, text, dryRun: true };
  }

  assertLiveWriteApprovedUnlessDryRun('reply', isDryRun());

  await checkRateLimit('tweet');
  const client = await getClient();
  const result = await client.v2.tweet(text, {
    reply: { in_reply_to_tweet_id: tweetId },
  });

  if (result.data.text && !result.data.text.includes(text)) {
    console.warn(
      `[twitter-client] Posted reply text differs from requested text; possible platform-side truncation. requested=${text.length} returned=${result.data.text.length}`,
    );
  }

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

  assertLiveWriteApprovedUnlessDryRun('like', isDryRun());

  await checkRateLimit('like');
  const client = await getClient();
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

  assertLiveWriteApprovedUnlessDryRun('retweet', isDryRun());

  await checkRateLimit('retweet');
  const client = await getClient();
  const me = await client.v2.me();
  await client.v2.retweet(me.data.id, tweetId);
  console.log(`[twitter-client] Retweeted: ${tweetId}`);
}

/**
 * Search for @mentions since a given tweet ID.
 */
export async function searchMentions(sinceId?: string): Promise<Tweet[]> {
  await checkRateLimit('mentions');
  const bearer = await getBearerClient();

  const identity = await resolveTwitterIdentity();
  const handle = identity.username;
  if (!handle) {
    throw new Error('Twitter username unavailable for mention search');
  }

  const timeline = await bearer.v2.search(`@${handle} -is:retweet`, {
    max_results: 20,
    since_id: sinceId,
    expansions: ['author_id', 'attachments.media_keys'],
    'user.fields': ['username'],
    'tweet.fields': [
      'created_at',
      'author_id',
      'conversation_id',
      'referenced_tweets',
      'attachments',
    ],
    'media.fields': ['type', 'url', 'preview_image_url', 'alt_text', 'duration_ms'],
  });

  const usernameById = new Map(
    (timeline.data?.includes?.users ?? [])
      .filter((user) => user.id && user.username)
      .map((user) => [user.id, user.username!] as const),
  );
  const mediaByKey = buildMediaMap(timeline.data?.includes?.media);

  updateRateLimit(
    'mentions',
    timeline.rateLimit?.remaining ?? 99,
    (timeline.rateLimit?.reset ?? 0) * 1000,
  );

  return (timeline.data?.data ?? []).map((t: TweetV2Like) => ({
    id: t.id,
    text: t.text,
    authorId: t.author_id,
    authorUsername: t.author_id ? usernameById.get(t.author_id) : undefined,
    createdAt: t.created_at,
    conversationId: t.conversation_id,
    referencedTweetIds: (t.referenced_tweets ?? [])
      .map((ref) => ref.id)
      .filter((id): id is string => Boolean(id)),
    media: mapTweetMedia(t, mediaByKey),
  }));
}

function sortTweetsOldestFirst(tweets: Tweet[]): Tweet[] {
  return [...tweets].sort((a, b) => {
    if (/^\d+$/.test(a.id) && /^\d+$/.test(b.id)) {
      return BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0;
    }
    return a.id.localeCompare(b.id);
  });
}

/**
 * Fetch recent tweets from a conversation thread. Read-only context plumbing for
 * mention replies; callers must still gate public writes separately.
 */
export async function fetchConversationTweets(
  conversationId: string,
  count = 10,
): Promise<Tweet[]> {
  if (!/^\d+$/.test(conversationId)) return [];
  await checkRateLimit('conversation-thread');
  const bearer = await getBearerClient();
  const timeline = await bearer.v2.search(`conversation_id:${conversationId} -is:retweet`, {
    max_results: Math.min(Math.max(count, 10), 100),
    expansions: ['author_id', 'attachments.media_keys'],
    'user.fields': ['username'],
    'tweet.fields': [
      'created_at',
      'author_id',
      'conversation_id',
      'referenced_tweets',
      'attachments',
    ],
    'media.fields': ['type', 'url', 'preview_image_url', 'alt_text', 'duration_ms'],
  });

  const usernameById = new Map(
    (timeline.data?.includes?.users ?? [])
      .filter((user) => user.id && user.username)
      .map((user) => [user.id, user.username!] as const),
  );
  const mediaByKey = buildMediaMap(timeline.data?.includes?.media);

  updateRateLimit(
    'conversation-thread',
    timeline.rateLimit?.remaining ?? 99,
    (timeline.rateLimit?.reset ?? 0) * 1000,
  );

  const tweets = (timeline.data?.data ?? []).map((t: TweetV2Like) => ({
    id: t.id,
    text: t.text,
    authorId: t.author_id,
    authorUsername: t.author_id ? usernameById.get(t.author_id) : undefined,
    createdAt: t.created_at,
    conversationId: t.conversation_id,
    referencedTweetIds: (t.referenced_tweets ?? [])
      .map((ref) => ref.id)
      .filter((id): id is string => Boolean(id)),
    media: mapTweetMedia(t, mediaByKey),
  }));

  return sortTweetsOldestFirst(tweets);
}

/**
 * Search recent tweets authored by a specific handle.
 */
export async function searchRecentTweetsByHandle(
  handle: string,
  count = 5,
): Promise<
  Array<{
    tweet: Tweet;
    metrics?: {
      likes?: number;
      reposts?: number;
      replies?: number;
      impressions?: number;
    };
  }>
> {
  const normalizedHandle = handle.replace(/^@/, '').trim().toLowerCase();
  const sanitizedHandle = normalizedHandle.replace(/[^a-z0-9_]/g, '');
  if (!sanitizedHandle || sanitizedHandle !== normalizedHandle || sanitizedHandle.length > 15) {
    return [];
  }

  await checkRateLimit('global-alpha-handle-search');
  const bearer = await getBearerClient();
  const timeline = await bearer.v2.search(`from:${sanitizedHandle} -is:retweet`, {
    max_results: Math.min(Math.max(count, 10), 100),
    expansions: ['author_id', 'attachments.media_keys'],
    'user.fields': ['username'],
    'tweet.fields': [
      'created_at',
      'author_id',
      'conversation_id',
      'referenced_tweets',
      'attachments',
      'public_metrics',
    ],
    'media.fields': ['type', 'url', 'preview_image_url', 'alt_text', 'duration_ms'],
  });

  const usernameById = new Map(
    (timeline.data?.includes?.users ?? [])
      .filter((user) => user.id && user.username)
      .map((user) => [user.id, user.username!] as const),
  );
  const mediaByKey = buildMediaMap(timeline.data?.includes?.media);

  updateRateLimit(
    'global-alpha-handle-search',
    timeline.rateLimit?.remaining ?? 99,
    (timeline.rateLimit?.reset ?? 0) * 1000,
  );

  return (timeline.data?.data ?? []).slice(0, count).map((t: TweetV2Like) => ({
    tweet: {
      id: t.id,
      text: t.text,
      authorId: t.author_id,
      authorUsername: t.author_id
        ? usernameById.get(t.author_id) ?? normalizedHandle
        : normalizedHandle,
      createdAt: t.created_at,
      conversationId: t.conversation_id,
      referencedTweetIds: (t.referenced_tweets ?? [])
        .map((ref) => ref.id)
        .filter((id): id is string => Boolean(id)),
      media: mapTweetMedia(t, mediaByKey),
    },
    metrics: {
      likes: t.public_metrics?.like_count ?? 0,
      reposts: t.public_metrics?.retweet_count ?? 0,
      replies: t.public_metrics?.reply_count ?? 0,
      impressions: t.public_metrics?.impression_count ?? 0,
    },
  }));
}

export async function getTimeline(count = 10): Promise<Tweet[]> {
  await checkRateLimit('timeline');
  const bearer = await getBearerClient();

  const identity = await resolveTwitterIdentity();
  const userId = identity.userId;
  if (!userId) {
    throw new Error('Twitter user id unavailable for timeline fetch');
  }

  const timeline = await bearer.v2.userTimeline(userId, {
    max_results: Math.min(count, 100),
    'tweet.fields': ['created_at', 'author_id'],
  });

  updateRateLimit(
    'timeline',
    timeline.rateLimit?.remaining ?? 99,
    (timeline.rateLimit?.reset ?? 0) * 1000,
  );

  return (timeline.data?.data ?? []).map((t: TweetV2Like) => ({
    id: t.id,
    text: t.text,
    authorId: t.author_id,
    createdAt: t.created_at,
  }));
}

export async function getRecentTweetMetrics(
  count = 10,
): Promise<TweetPerformanceMetrics[]> {
  if (isDryRun()) {
    return [];
  }

  try {
    await checkRateLimit('tweet-metrics');
    const bearer = await getBearerClient();
    const identity = await resolveTwitterIdentity();
    const userId = identity.userId;
    if (!userId) {
      return [];
    }

    const timeline = await bearer.v2.userTimeline(userId, {
      max_results: Math.min(count, 100),
      'tweet.fields': ['public_metrics'],
    });

    updateRateLimit(
      'tweet-metrics',
      timeline.rateLimit?.remaining ?? 99,
      (timeline.rateLimit?.reset ?? 0) * 1000,
    );

    return (timeline.data?.data ?? []).map((tweet: TweetV2Like) => ({
      tweetId: tweet.id,
      impressions: tweet.public_metrics?.impression_count ?? 0,
      likes: tweet.public_metrics?.like_count ?? 0,
      shares: tweet.public_metrics?.retweet_count ?? 0,
      replies: tweet.public_metrics?.reply_count ?? 0,
    }));
  } catch {
    return [];
  }
}
