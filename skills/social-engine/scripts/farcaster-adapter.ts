/**
 * Social Engine — Farcaster Adapter
 * Farcaster integration via Neynar API (or configurable provider).
 * Mirrors the Twitter client pattern with DRY_RUN mode support.
 *
 * Required env vars:
 *   FARCASTER_API_KEY        — Neynar API key
 *   FARCASTER_SIGNER_UUID    — Signer UUID for write operations
 *   FARCASTER_API_PROVIDER   — 'neynar' (default) | future providers
 *   SOCIAL_DRY_RUN           — 'false' to post live (default: true)
 */

import {
  assertLiveWriteApprovedUnlessDryRun,
  type LiveSocialWriteApprovalScope,
} from './live-write-approval.js';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CastResult {
  hash: string;
  author: { fid: number; username: string };
  text: string;
  timestamp: string;
  channel?: string;
}

export interface FarcasterProfile {
  fid: number;
  username: string;
  displayName: string;
  bio: string;
  pfpUrl: string;
  followerCount: number;
  followingCount: number;
}

export interface Cast {
  hash: string;
  text: string;
  timestamp: string;
  reactions: { likes: number; recasts: number };
  replies: number;
}

export interface PostCastOptions {
  channelId?: string;
  parentHash?: string;
  embeds?: string[];
  approvalScope?: LiveSocialWriteApprovalScope;
}

// ─── Rate limit state ─────────────────────────────────────────────────────────

interface RateLimitState {
  remaining: number;
  resetMs: number;
}

/** Default remaining requests used when the API doesn't return rate limit headers. */
const DEFAULT_RATE_LIMIT_REMAINING = 99;

const rateLimits: Map<string, RateLimitState> = new Map();

function checkRateLimit(endpoint: string): void {
  const state = rateLimits.get(endpoint);
  if (!state) return;
  if (state.remaining <= 5) {
    console.warn(
      `[farcaster-adapter] ⚠️ Rate limit approaching for ${endpoint}: ${state.remaining} requests remaining. Resets at ${new Date(state.resetMs).toISOString()}`,
    );
  }
}

function updateRateLimit(endpoint: string, remaining: number, resetMs: number): void {
  rateLimits.set(endpoint, { remaining, resetMs });
}

// ─── FarcasterAdapter class ───────────────────────────────────────────────────

export class FarcasterAdapter {
  private readonly apiKey: string;
  private readonly signerUuid: string;
  private readonly baseUrl: string;
  private readonly dryRun: boolean;

  constructor() {
    this.apiKey = process.env.FARCASTER_API_KEY ?? '';
    this.signerUuid = process.env.FARCASTER_SIGNER_UUID ?? '';
    const provider = process.env.FARCASTER_API_PROVIDER ?? 'neynar';
    this.baseUrl =
      provider === 'neynar'
        ? 'https://api.neynar.com/v2/farcaster'
        : 'https://api.neynar.com/v2/farcaster';
    this.dryRun =
      process.env.FARCASTER_DRY_RUN !== undefined
        ? process.env.FARCASTER_DRY_RUN !== 'false'
        : process.env.SOCIAL_DRY_RUN !== 'false';
  }

  private headers(write = false): Record<string, string> {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-api-key': this.apiKey,
    };
    if (write && !this.signerUuid) {
      throw new Error('FARCASTER_SIGNER_UUID is required for write operations.');
    }
    return h;
  }

  /**
   * Post a cast to Farcaster.
   * Supports channel posting, replies, and embeds.
   */
  async postCast(text: string, options?: PostCastOptions): Promise<CastResult> {
    if (text.length > 320) {
      throw new Error(`Cast too long: ${text.length} chars (max 320)`);
    }

    if (this.dryRun) {
      console.log(
        `[farcaster-adapter] DRY_RUN — would post cast${options?.channelId ? ` to /${options.channelId}` : ''}:\n  "${text}"`,
      );
      return {
        hash: `dry-${Date.now()}`,
        author: { fid: 0, username: 'dry-run' },
        text,
        timestamp: new Date().toISOString(),
        channel: options?.channelId,
      };
    }

    assertLiveWriteApprovedUnlessDryRun(
      'farcaster cast',
      this.dryRun,
      options?.approvalScope,
    );

    if (!this.apiKey) throw new Error('FARCASTER_API_KEY is not set.');

    checkRateLimit('cast');

    try {
      const body: Record<string, unknown> = {
        signer_uuid: this.signerUuid,
        text,
      };
      if (options?.channelId) body.channel_id = options.channelId;
      if (options?.parentHash) body.parent = options.parentHash;
      if (options?.embeds?.length) {
        body.embeds = options.embeds.map((url) => ({ url }));
      }

      const res = await fetch(`${this.baseUrl}/cast`, {
        method: 'POST',
        headers: this.headers(true),
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Neynar API error ${res.status}: ${err}`);
      }

      const data = (await res.json()) as {
        cast: {
          hash: string;
          author: { fid: number; username: string };
          text: string;
          timestamp: string;
          channel?: { id: string };
        };
      };

      // Update rate limit from response headers
      const remaining = Number(res.headers.get('x-ratelimit-remaining') ?? DEFAULT_RATE_LIMIT_REMAINING);
      const reset = Number(res.headers.get('x-ratelimit-reset') ?? 0) * 1000;
      updateRateLimit('cast', remaining, reset);

      console.log(`[farcaster-adapter] Posted cast: ${data.cast.hash}`);
      return {
        hash: data.cast.hash,
        author: { fid: data.cast.author.fid, username: data.cast.author.username },
        text: data.cast.text,
        timestamp: data.cast.timestamp,
        channel: data.cast.channel?.id,
      };
    } catch (err) {
      console.error('[farcaster-adapter] postCast error:', (err as Error).message);
      throw err;
    }
  }

  /**
   * Fetch a Farcaster user profile by FID.
   */
  async getProfile(fid: number): Promise<FarcasterProfile> {
    if (!this.apiKey) throw new Error('FARCASTER_API_KEY is not set.');

    checkRateLimit('user');

    try {
      const res = await fetch(`${this.baseUrl}/user/bulk?fids=${fid}`, {
        headers: this.headers(),
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Neynar API error ${res.status}: ${err}`);
      }

      const data = (await res.json()) as {
        users: Array<{
          fid: number;
          username: string;
          display_name: string;
          profile: { bio: { text: string } };
          pfp_url: string;
          follower_count: number;
          following_count: number;
        }>;
      };

      const user = data.users[0];
      if (!user) throw new Error(`No user found for FID ${fid}`);

      return {
        fid: user.fid,
        username: user.username,
        displayName: user.display_name,
        bio: user.profile?.bio?.text ?? '',
        pfpUrl: user.pfp_url ?? '',
        followerCount: user.follower_count ?? 0,
        followingCount: user.following_count ?? 0,
      };
    } catch (err) {
      console.error('[farcaster-adapter] getProfile error:', (err as Error).message);
      throw err;
    }
  }

  /**
   * Fetch recent casts by a given FID.
   */
  async getCastsByFid(fid: number, limit = 10): Promise<Cast[]> {
    if (!this.apiKey) throw new Error('FARCASTER_API_KEY is not set.');

    checkRateLimit('casts');

    try {
      const res = await fetch(
        `${this.baseUrl}/feed/user/casts?fid=${fid}&limit=${Math.min(limit, 100)}&include_replies=false`,
        { headers: this.headers() },
      );

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Neynar API error ${res.status}: ${err}`);
      }

      const data = (await res.json()) as {
        casts: Array<{
          hash: string;
          text: string;
          timestamp: string;
          reactions: { likes_count: number; recasts_count: number };
          replies: { count: number };
        }>;
      };

      return (data.casts ?? []).map((c) => ({
        hash: c.hash,
        text: c.text,
        timestamp: c.timestamp,
        reactions: {
          likes: c.reactions?.likes_count ?? 0,
          recasts: c.reactions?.recasts_count ?? 0,
        },
        replies: c.replies?.count ?? 0,
      }));
    } catch (err) {
      console.error('[farcaster-adapter] getCastsByFid error:', (err as Error).message);
      throw err;
    }
  }

  /**
   * React to a cast — like or recast.
   */
  async reactToCast(castHash: string, type: 'like' | 'recast'): Promise<void> {
    if (this.dryRun) {
      console.log(`[farcaster-adapter] DRY_RUN — would ${type} cast: ${castHash}`);
      return;
    }

    assertLiveWriteApprovedUnlessDryRun(`farcaster ${type}`, this.dryRun);

    if (!this.apiKey) throw new Error('FARCASTER_API_KEY is not set.');

    checkRateLimit('reaction');

    try {
      const res = await fetch(`${this.baseUrl}/reaction`, {
        method: 'POST',
        headers: this.headers(true),
        body: JSON.stringify({
          signer_uuid: this.signerUuid,
          reaction_type: type,
          target: castHash,
        }),
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Neynar API error ${res.status}: ${err}`);
      }

      console.log(`[farcaster-adapter] ${type === 'like' ? 'Liked' : 'Recasted'}: ${castHash}`);
    } catch (err) {
      console.error('[farcaster-adapter] reactToCast error:', (err as Error).message);
      throw err;
    }
  }
}
