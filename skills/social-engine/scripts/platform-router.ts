/**
 * Social Engine — Platform Router
 * Unified cross-post orchestrator that routes content through all
 * enabled platform adapters (Twitter, Farcaster, Moltbook).
 *
 * Platforms are enabled via SOCIAL_PLATFORMS_ENABLED env var:
 *   SOCIAL_PLATFORMS_ENABLED=twitter,farcaster,moltbook
 *
 * Content is automatically truncated per-platform if needed.
 */

import { postTweet } from './twitter-client.js';
import { FarcasterAdapter } from './farcaster-adapter.js';
import { MoltbookAdapter } from './moltbook-adapter.js';

// ─── Types ────────────────────────────────────────────────────────────────────

export type Platform = 'twitter' | 'farcaster' | 'moltbook';

export interface PlatformConfig {
  platforms: Platform[];
}

export interface CrossPostOptions {
  farcasterChannelId?: string;
  moltbookTags?: string[];
}

export interface PlatformPostOptions {
  farcasterChannelId?: string;
  moltbookTags?: string[];
}

export interface PostResult {
  platform: string;
  success: boolean;
  postId?: string;
  error?: string;
}

export interface CrossPostResult {
  results: PostResult[];
  successCount: number;
  failCount: number;
}

export interface AggregatedSocialStats {
  platforms: Platform[];
  totalPlatforms: number;
  activePlatforms: number;
  dryRun: boolean;
}

export interface PlatformStatus {
  platform: Platform;
  enabled: boolean;
  configured: boolean;
}

// ─── Platform character limits ────────────────────────────────────────────────

const PLATFORM_CHAR_LIMITS: Record<Platform, number> = {
  twitter: 280,
  farcaster: 320,
  moltbook: 1000,
};

function adaptContent(content: string, platform: Platform): string {
  const limit = PLATFORM_CHAR_LIMITS[platform];
  if (content.length <= limit) return content;
  return content.slice(0, limit - 1) + '…';
}

// ─── PlatformRouter class ─────────────────────────────────────────────────────

export class PlatformRouter {
  private readonly platforms: Platform[];
  private readonly farcaster: FarcasterAdapter;
  private readonly moltbook: MoltbookAdapter;
  private readonly dryRun: boolean;

  constructor(config?: PlatformConfig) {
    const envPlatforms = process.env.SOCIAL_PLATFORMS_ENABLED ?? 'twitter';
    const enabledPlatforms = envPlatforms
      .split(',')
      .map((p) => p.trim().toLowerCase() as Platform)
      .filter((p): p is Platform =>
        ['twitter', 'farcaster', 'moltbook'].includes(p),
      );

    this.platforms = config?.platforms ?? enabledPlatforms;
    this.farcaster = new FarcasterAdapter();
    this.moltbook = new MoltbookAdapter();
    this.dryRun = process.env.SOCIAL_DRY_RUN !== 'false';
  }

  /**
   * Cross-post to all enabled platforms.
   * Fire-and-forget per platform — if one fails, others still post.
   */
  async crossPost(content: string, options?: CrossPostOptions): Promise<CrossPostResult> {
    const results: PostResult[] = await Promise.all(
      this.platforms.map((platform) =>
        this.postTo(platform, content, options).then(
          (r) => r,
          (err: Error) => ({
            platform,
            success: false,
            error: err.message,
          }),
        ),
      ),
    );

    const successCount = results.filter((r) => r.success).length;
    const failCount = results.filter((r) => !r.success).length;

    if (this.dryRun) {
      console.log(
        `[platform-router] DRY_RUN cross-post: ${successCount}/${results.length} platforms`,
      );
    } else {
      console.log(
        `[platform-router] Cross-post complete: ${successCount} succeeded, ${failCount} failed`,
      );
    }

    return { results, successCount, failCount };
  }

  /**
   * Post to a specific platform.
   */
  async postTo(
    platform: Platform,
    content: string,
    options?: PlatformPostOptions,
  ): Promise<PostResult> {
    const adapted = adaptContent(content, platform);

    try {
      switch (platform) {
        case 'twitter': {
          const result = await postTweet(adapted);
          return { platform, success: true, postId: result.id };
        }
        case 'farcaster': {
          const result = await this.farcaster.postCast(adapted, {
            channelId: options?.farcasterChannelId,
          });
          return { platform, success: true, postId: result.hash };
        }
        case 'moltbook': {
          const result = await this.moltbook.createPost(adapted, {
            tags: options?.moltbookTags,
          });
          return { platform, success: true, postId: result.id };
        }
        default: {
          return { platform, success: false, error: `Unknown platform: ${platform}` };
        }
      }
    } catch (err) {
      console.error(`[platform-router] Failed to post to ${platform}:`, (err as Error).message);
      return { platform, success: false, error: (err as Error).message };
    }
  }

  /**
   * Get aggregated social stats across all enabled platforms.
   */
  async getAggregatedStats(): Promise<AggregatedSocialStats> {
    return {
      platforms: this.platforms,
      totalPlatforms: this.platforms.length,
      activePlatforms: this.platforms.length,
      dryRun: this.dryRun,
    };
  }

  /**
   * Get platform health status — which platforms are enabled and configured.
   */
  getStatus(): PlatformStatus[] {
    const allPlatforms: Platform[] = ['twitter', 'farcaster', 'moltbook'];

    return allPlatforms.map((platform) => {
      const enabled = this.platforms.includes(platform);
      let configured = false;

      switch (platform) {
        case 'twitter':
          configured = !!(
            process.env.TWITTER_API_KEY &&
            process.env.TWITTER_API_SECRET &&
            process.env.TWITTER_ACCESS_TOKEN &&
            process.env.TWITTER_ACCESS_SECRET
          );
          break;
        case 'farcaster':
          configured = !!(
            process.env.FARCASTER_API_KEY && process.env.FARCASTER_SIGNER_UUID
          );
          break;
        case 'moltbook':
          configured = !!process.env.MOLTBOOK_API_KEY;
          break;
      }

      return { platform, enabled, configured };
    });
  }
}
