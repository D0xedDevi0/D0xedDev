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
import { isPublishPlatform, parseEnabledPlatforms, resolveTwitterEnv } from './social-runtime.js';
import type { LiveSocialWriteApprovalScope } from './live-write-approval.js';

// ─── Types ────────────────────────────────────────────────────────────────────

export type Platform = 'twitter' | 'farcaster' | 'moltbook';

export interface PlatformConfig {
  platforms: Platform[];
}

export interface CrossPostOptions {
  farcasterChannelId?: string;
  moltbookTags?: string[];
  visualMediaReceipt?: VisualMediaAttachmentInput;
  approvalScope?: LiveSocialWriteApprovalScope;
}

export interface VisualMediaAttachmentInput {
  id: string;
  provider: string;
  status: string;
  assetUrl?: string;
  localPath?: string;
  platform?: string;
  aspectRatio?: string;
  width?: number;
  height?: number;
  reason?: string;
}

export interface PlatformVisualMediaAttachment {
  receiptId: string;
  provider: string;
  status: string;
  ready: boolean;
  uploadEnabled: boolean;
  assetUrl?: string;
  localPath?: string;
  platform?: string;
  aspectRatio?: string;
  width?: number;
  height?: number;
  reason?: string;
  /** Upload source for the X adapter (localPath preferred; url fallback). */
  source?: { localPath?: string; url?: string; mediaType?: string };
}

export interface PlatformPostOptions {
  farcasterChannelId?: string;
  moltbookTags?: string[];
  visualMediaAttachment?: PlatformVisualMediaAttachment;
  mediaIds?: string[];
  approvalScope?: LiveSocialWriteApprovalScope;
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

// ─── Visual media upload policy ───────────────────────────────────────────────
/**
 * Review-only lane: generated media is surfaced as a receipt for review and is
 * never uploaded/attached to a platform until the operator explicitly enables
 * publishing here. Keep in lockstep with the literal type on
 * `PublicVisualMediaStatus.uploadEnabled` (app/lib/public-status.ts) and the two
 * contract tests (test-platform-visual-attachment-metadata,
 * test-one-shot-visual-media-smoke).
 */
const VISUAL_MEDIA_UPLOAD_ENABLED = false;

export function buildPlatformAttachmentMetadata(
  receipt: VisualMediaAttachmentInput,
): PlatformVisualMediaAttachment {
  const hasAsset = Boolean(receipt.assetUrl?.trim() || receipt.localPath?.trim());
  const ready = receipt.status === 'generated' && hasAsset;
  const fallbackReason = ready
    ? 'Generated media is ready for review; platform upload remains disabled in this lane.'
    : receipt.reason ||
      (receipt.status === 'planned'
        ? 'Visual media is planned/dry-run only.'
        : 'Generated media asset URL or local path is missing.');

  return {
    receiptId: receipt.id,
    provider: receipt.provider,
    status: receipt.status,
    ready,
    uploadEnabled: VISUAL_MEDIA_UPLOAD_ENABLED,
    ...(receipt.assetUrl?.trim() ? { assetUrl: receipt.assetUrl.trim() } : {}),
    ...(receipt.localPath?.trim() ? { localPath: receipt.localPath.trim() } : {}),
    ...(receipt.platform?.trim() ? { platform: receipt.platform.trim() } : {}),
    ...(receipt.aspectRatio?.trim()
      ? { aspectRatio: receipt.aspectRatio.trim() }
      : {}),
    ...(typeof receipt.width === 'number' && receipt.width > 0
      ? { width: receipt.width }
      : {}),
    ...(typeof receipt.height === 'number' && receipt.height > 0
      ? { height: receipt.height }
      : {}),
    ...(ready && (receipt.localPath?.trim() || receipt.assetUrl?.trim())
      ? {
          source: {
            ...(receipt.localPath?.trim()
              ? { localPath: receipt.localPath.trim() }
              : {}),
            ...(receipt.assetUrl?.trim() ? { url: receipt.assetUrl.trim() } : {}),
          },
        }
      : {}),
    reason: fallbackReason,
  };
}

export function buildPlatformPostOptions(
  options: CrossPostOptions = {},
): PlatformPostOptions {
  const attachment = options.visualMediaReceipt
    ? buildPlatformAttachmentMetadata(options.visualMediaReceipt)
    : undefined;

  return {
    ...(options.farcasterChannelId ? { farcasterChannelId: options.farcasterChannelId } : {}),
    ...(options.moltbookTags ? { moltbookTags: options.moltbookTags } : {}),
    ...(options.approvalScope ? { approvalScope: options.approvalScope } : {}),
    ...(attachment ? { visualMediaAttachment: attachment } : {}),
  };
}

// ─── PlatformRouter class ─────────────────────────────────────────────────────

export class PlatformRouter {
  private readonly platforms: Platform[];
  private readonly farcaster: FarcasterAdapter;
  private readonly moltbook: MoltbookAdapter;
  private readonly dryRun: boolean;

  constructor(config?: PlatformConfig) {
    const enabledPlatforms = parseEnabledPlatforms(process.env).filter(isPublishPlatform);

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
    const platformOptions = buildPlatformPostOptions(options);
    const results: PostResult[] = await Promise.all(
      this.platforms.map((platform) =>
        this.postTo(platform, content, platformOptions).then(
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
          const attachment = options?.visualMediaAttachment;
          const result = await postTweet(adapted, {
            approvalScope: options?.approvalScope,
            ...(attachment?.ready && attachment.uploadEnabled && attachment.source
              ? { visualMedia: attachment.source }
              : {}),
          });
          return { platform, success: true, postId: result.id };
        }
        case 'farcaster': {
          const result = await this.farcaster.postCast(adapted, {
            channelId: options?.farcasterChannelId,
            approvalScope: options?.approvalScope,
          });
          return { platform, success: true, postId: result.hash };
        }
        case 'moltbook': {
          const result = await this.moltbook.createPost(adapted, {
            tags: options?.moltbookTags,
            approvalScope: options?.approvalScope,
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
          {
            const twitter = resolveTwitterEnv(process.env);
            configured = !!(
              twitter.apiKey &&
              twitter.apiSecret &&
              twitter.accessToken &&
              twitter.accessSecret
            );
          }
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
