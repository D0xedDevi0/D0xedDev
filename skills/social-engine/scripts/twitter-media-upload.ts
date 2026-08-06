/**
 * twitter-media-upload.ts
 *
 * Chunked X (Twitter) media upload adapter that closes the gap between the
 * VISUAL_ENGINE receipt (a Fal.ai/Flux image asset) and an actual posted tweet.
 *
 * The social-engine scheduler generates a `VisualMediaReceipt` (with either a
 * local cached path or a remote Fal URL) and hands it to `crossPost`, but the
 * X posting path previously discarded the receipt before upload. This module
 * turns a receipt into an X `media_id` via the INIT -> APPEND -> FINALIZE
 * (-> STATUS poll) chunked upload protocol.
 *
 * Safety:
 * - No-op friendly: callers only invoke this on LIVE posts. On dry-run the
 *   tweet is sent without media and this module is never reached.
 * - Retries are bounded and the upload never swallows a fatal auth error.
 * - If a local cached path is present it is preferred; otherwise the (possibly
 *   ephemeral) remote Fal URL is downloaded and cached before upload so the
 *   bytes are stable for the duration of the upload.
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { TwitterApi } from 'twitter-api-v2';

const DEFAULT_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MiB chunks (X allows up to 5 MiB)
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_BASE_MS = 750;

export interface VisualMediaUploadSource {
  /** Local filesystem path to the already-cached asset. Preferred when present. */
  localPath?: string;
  /** Remote URL (e.g. Fal CDN) used only when localPath is missing. */
  url?: string;
  /** Receipt id, used only for cache naming / logs. */
  receiptId?: string;
  /** mime type when known; otherwise inferred from file extension. */
  mediaType?: string;
}

export interface VisualMediaUploadResult {
  mediaId: string;
  /** Local path actually used for the upload (may be the cached download). */
  usedLocalPath: string;
}

function inferMediaType(filePath: string, fallback?: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  return fallback ?? 'image/png';
}

function cacheDir(): string {
  const dir = join(tmpdir(), 'd0xeddev-visual-cache');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Download a remote asset (e.g. an ephemeral Fal CDN URL) into the local cache
 * so upload bytes are stable. Returns the cached path.
 */
export async function downloadAssetToCache(
  url: string,
  receiptId?: string,
  mediaType?: string,
): Promise<string> {
  const res = await fetch(url);
  if (!res.ok || !res.body) {
    throw new Error(
      `Failed to download visual asset from ${url}: HTTP ${res.status}`,
    );
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const ext = mediaType?.includes('png')
    ? 'png'
    : mediaType?.includes('jpeg')
      ? 'jpg'
      : mediaType?.includes('gif')
        ? 'gif'
        : mediaType?.includes('webp')
          ? 'webp'
          : 'png';
  const fileName = `${receiptId ?? `asset-${Date.now()}`}.${ext}`;
  const outPath = join(cacheDir(), fileName);
  writeFileSync(outPath, buf);
  return outPath;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface XProcessingInfo {
  state: 'pending' | 'in_progress' | 'succeeded' | 'failed';
  check_after_secs?: number;
  error?: { code: number; name?: string; message?: string };
}

interface XMediaFinalizeResponse {
  media_id_string: string;
  processing_info?: XProcessingInfo;
}

/**
 * Upload a visual-media receipt to X and return its `media_id`.
 *
 * @param client  An authenticated twitter-api-v2 client.
 * @param source  The receipt's local path and/or remote URL.
 * @param options Retry / chunk tuning (optional).
 */
export async function uploadVisualMediaToX(
  client: TwitterApi,
  source: VisualMediaUploadSource,
  options: {
    chunkBytes?: number;
    maxRetries?: number;
    retryBaseMs?: number;
  } = {},
): Promise<VisualMediaUploadResult> {
  const chunkBytes = options.chunkBytes ?? DEFAULT_CHUNK_BYTES;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const retryBaseMs = options.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;

  // 1) Resolve a stable local path (prefer existing cache, else download).
  let localPath: string;
  if (source.localPath && existsSync(source.localPath)) {
    localPath = source.localPath;
  } else if (source.url) {
    localPath = await downloadAssetToCache(
      source.url,
      source.receiptId,
      source.mediaType,
    );
  } else {
    throw new Error(
      'uploadVisualMediaToX: no localPath or url provided in receipt source.',
    );
  }

  const mediaType = inferMediaType(localPath, source.mediaType);
  const totalBytes = Buffer.byteLength(readFileSync(localPath));

  let lastError: unknown;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      // INIT
      const initRes = await client.v2.post<{ media_id_string: string }>(
        'media/upload.json',
        {
          command: 'INIT',
          total_bytes: totalBytes,
          media_type: mediaType,
        },
      );
      const mediaId = initRes.media_id_string;
      if (!mediaId) {
        throw new Error('X media INIT returned no media_id_string.');
      }

      // APPEND (chunked, base64)
      const fileBuf = readFileSync(localPath);
      const totalChunks = Math.ceil(totalBytes / chunkBytes);
      for (let segmentIndex = 0; segmentIndex < totalChunks; segmentIndex++) {
        const slice = fileBuf.subarray(
          segmentIndex * chunkBytes,
          Math.min((segmentIndex + 1) * chunkBytes, totalBytes),
        );
        await client.v2.post('media/upload.json', {
          command: 'APPEND',
          media_id: mediaId,
          segment_index: segmentIndex,
          media_data: slice.toString('base64'),
        });
      }

      // FINALIZE
      const finalRes = (await client.v2.post('media/upload.json', {
        command: 'FINALIZE',
        media_id: mediaId,
      })) as unknown as XMediaFinalizeResponse;

      // Poll for async processing (videos/images that exceed inline limits).
      const processing = finalRes.processing_info;
      if (processing && processing.state !== 'succeeded') {
        let state = processing.state;
        let wait = (processing.check_after_secs ?? 1) * 1000;
        let polls = 0;
        while (state === 'pending' || state === 'in_progress') {
          if (polls++ > 30) {
            throw new Error('X media processing timed out after FINALIZE.');
          }
          await sleep(wait);
          const statusRes = await client.v2.get<XMediaFinalizeResponse>(
            'media/upload.json',
            { command: 'STATUS', media_id: mediaId },
          );
          const info = statusRes.processing_info;
          if (!info) break;
          state = info.state;
          if (info.state === 'failed') {
            throw new Error(
              `X media processing failed: ${
                info.error?.message ?? info.error?.name ?? 'unknown'
              }`,
            );
          }
          wait = (info.check_after_secs ?? 1) * 1000;
        }
      }

      return { mediaId, usedLocalPath: localPath };
    } catch (err) {
      lastError = err;
      // Do not retry on auth/permission errors — they will not recover.
      const msg = (err as Error)?.message ?? String(err);
      if (/401|403|unauthorized|forbidden|not authorized/i.test(msg)) {
        throw err;
      }
      if (attempt < maxRetries - 1) {
        await sleep(retryBaseMs * Math.pow(2, attempt));
      }
    }
  }
  throw new Error(
    `uploadVisualMediaToX failed after ${maxRetries} attempts: ${
      (lastError as Error)?.message ?? String(lastError)
    }`,
  );
}
