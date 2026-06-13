/**
 * Social Engine — Moltbook Adapter
 * Moltbook integration for Base-native social posting.
 * Mirrors the Twitter client pattern with DRY_RUN mode support.
 *
 * TODO: Moltbook is an emerging Base-native social platform. The API contract
 * may change as the platform evolves — update this adapter accordingly.
 * Track API changes at MOLTBOOK_API_URL (default: https://api.moltbook.com/v1).
 *
 * Required env vars:
 *   MOLTBOOK_API_URL           — API base URL (default: https://api.moltbook.com/v1)
 *   MOLTBOOK_API_KEY           — API key for auth
 *   SOCIAL_DRY_RUN             — 'false' to post live (default: true)
 */

import {
  assertLiveWriteApprovedUnlessDryRun,
  type LiveSocialWriteApprovalScope,
} from './live-write-approval.js';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface MoltbookPost {
  id: string;
  content: string;
  author: { wallet: string; displayName: string };
  tags: string[];
  timestamp: string;
  engagement: { likes: number; shares: number; comments: number };
}

export interface MoltbookProfile {
  wallet: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  postCount: number;
  followerCount: number;
}

export interface CreatePostOptions {
  tags?: string[];
  mediaUrls?: string[];
  approvalScope?: LiveSocialWriteApprovalScope;
}

// ─── MoltbookAdapter class ────────────────────────────────────────────────────

export class MoltbookAdapter {
  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly dryRun: boolean;

  constructor() {
    this.apiUrl = process.env.MOLTBOOK_API_URL ?? 'https://api.moltbook.com/v1';
    this.apiKey = process.env.MOLTBOOK_API_KEY ?? '';
    this.dryRun =
      process.env.MOLTBOOK_DRY_RUN !== undefined
        ? process.env.MOLTBOOK_DRY_RUN !== 'false'
        : process.env.SOCIAL_DRY_RUN !== 'false';
  }

  private headers(): Record<string, string> {
    if (!this.apiKey) {
      throw new Error('MOLTBOOK_API_KEY is not set.');
    }
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.apiKey}`,
    };
  }

  /**
   * Create a new Moltbook post.
   * Supports optional tags and media URLs.
   */
  async createPost(content: string, options?: CreatePostOptions): Promise<MoltbookPost> {
    if (this.dryRun) {
      console.log(
        `[moltbook-adapter] DRY_RUN — would create post${options?.tags?.length ? ` [${options.tags.join(', ')}]` : ''}:\n  "${content}"`,
      );
      return {
        id: `dry-${Date.now()}`,
        content,
        author: { wallet: '0x0000000000000000000000000000000000000000', displayName: 'dry-run' },
        tags: options?.tags ?? [],
        timestamp: new Date().toISOString(),
        engagement: { likes: 0, shares: 0, comments: 0 },
      };
    }

    assertLiveWriteApprovedUnlessDryRun(
      'moltbook post',
      this.dryRun,
      options?.approvalScope,
    );

    if (!this.apiKey) throw new Error('MOLTBOOK_API_KEY is not set.');

    try {
      const body: Record<string, unknown> = { content };
      if (options?.tags?.length) body.tags = options.tags;
      if (options?.mediaUrls?.length) body.media_urls = options.mediaUrls;

      const res = await fetch(`${this.apiUrl}/posts`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Moltbook API error ${res.status}: ${err}`);
      }

      const data = (await res.json()) as {
        post: {
          id: string;
          content: string;
          author: { wallet: string; display_name: string };
          tags: string[];
          created_at: string;
          engagement: { likes: number; shares: number; comments: number };
        };
      };

      console.log(`[moltbook-adapter] Created post: ${data.post.id}`);
      return {
        id: data.post.id,
        content: data.post.content,
        author: { wallet: data.post.author.wallet, displayName: data.post.author.display_name },
        tags: data.post.tags ?? [],
        timestamp: data.post.created_at,
        engagement: data.post.engagement ?? { likes: 0, shares: 0, comments: 0 },
      };
    } catch (err) {
      console.error('[moltbook-adapter] createPost error:', (err as Error).message);
      throw err;
    }
  }

  /**
   * Fetch a Moltbook profile by wallet address.
   */
  async getProfile(walletAddress: string): Promise<MoltbookProfile> {
    if (!this.apiKey) throw new Error('MOLTBOOK_API_KEY is not set.');

    try {
      const res = await fetch(
        `${this.apiUrl}/profiles/${encodeURIComponent(walletAddress)}`,
        { headers: this.headers() },
      );

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Moltbook API error ${res.status}: ${err}`);
      }

      const data = (await res.json()) as {
        profile: {
          wallet: string;
          display_name: string;
          bio: string;
          avatar_url: string;
          post_count: number;
          follower_count: number;
        };
      };

      return {
        wallet: data.profile.wallet,
        displayName: data.profile.display_name,
        bio: data.profile.bio ?? '',
        avatarUrl: data.profile.avatar_url ?? '',
        postCount: data.profile.post_count ?? 0,
        followerCount: data.profile.follower_count ?? 0,
      };
    } catch (err) {
      console.error('[moltbook-adapter] getProfile error:', (err as Error).message);
      throw err;
    }
  }

  /**
   * Fetch recent feed posts.
   */
  async getFeed(limit = 20): Promise<MoltbookPost[]> {
    if (!this.apiKey) throw new Error('MOLTBOOK_API_KEY is not set.');

    try {
      const res = await fetch(
        `${this.apiUrl}/feed?limit=${Math.min(limit, 100)}`,
        { headers: this.headers() },
      );

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Moltbook API error ${res.status}: ${err}`);
      }

      const data = (await res.json()) as {
        posts: Array<{
          id: string;
          content: string;
          author: { wallet: string; display_name: string };
          tags: string[];
          created_at: string;
          engagement: { likes: number; shares: number; comments: number };
        }>;
      };

      return (data.posts ?? []).map((p) => ({
        id: p.id,
        content: p.content,
        author: { wallet: p.author.wallet, displayName: p.author.display_name },
        tags: p.tags ?? [],
        timestamp: p.created_at,
        engagement: p.engagement ?? { likes: 0, shares: 0, comments: 0 },
      }));
    } catch (err) {
      console.error('[moltbook-adapter] getFeed error:', (err as Error).message);
      throw err;
    }
  }

  /**
   * Engage with a post — like, share, or comment.
   */
  async engagePost(
    postId: string,
    type: 'like' | 'share' | 'comment',
    comment?: string,
  ): Promise<void> {
    if (this.dryRun) {
      console.log(
        `[moltbook-adapter] DRY_RUN — would ${type} post ${postId}${comment ? `: "${comment}"` : ''}`,
      );
      return;
    }

    assertLiveWriteApprovedUnlessDryRun(`moltbook ${type}`, this.dryRun);

    if (!this.apiKey) throw new Error('MOLTBOOK_API_KEY is not set.');

    try {
      const body: Record<string, unknown> = { type };
      if (type === 'comment' && comment) body.comment = comment;

      const res = await fetch(`${this.apiUrl}/posts/${postId}/engage`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Moltbook API error ${res.status}: ${err}`);
      }

      console.log(`[moltbook-adapter] ${type} on post ${postId}`);
    } catch (err) {
      console.error('[moltbook-adapter] engagePost error:', (err as Error).message);
      throw err;
    }
  }
}
