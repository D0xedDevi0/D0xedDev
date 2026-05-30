/**
 * skills/security-framework/scripts/rate-limiter.ts
 *
 * Rate limiter that returns Express-compatible middleware.
 * Supports per-IP and per-wallet rate limiting via a configurable key generator.
 *
 * Store selection:
 *   - Redis store (RedisRateLimitStore) when REDIS_URL env var is set or `redisUrl` option
 *     is passed — suitable for multi-process / multi-instance PM2 deployments.
 *   - In-memory store (InMemoryRateLimitStore) otherwise — single-process only, suitable
 *     for development and single-instance setups.
 *
 * Fail-open: if Redis becomes unavailable the rate limiter falls back to allowing the
 * request rather than blocking it, to avoid cascading outages.
 */

import type { Request, Response, NextFunction, RequestHandler } from 'express';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface RateLimiterOptions {
  /** Time window in milliseconds (e.g. 60_000 for 1 minute). */
  windowMs: number;
  /** Maximum number of requests allowed per key within the window. */
  maxRequests: number;
  /**
   * Function to derive a rate-limit key from the request.
   * Defaults to `req.ip`.
   */
  keyGenerator?: (req: Request) => string;
  /**
   * Redis connection URL (e.g. `redis://localhost:6379`).
   * If not provided, falls back to `process.env.REDIS_URL`, then in-memory.
   */
  redisUrl?: string;
}

/** Store interface — both Redis and in-memory stores implement this. */
export interface RateLimitStore {
  /**
   * Record a hit for the given key and return the total number of hits
   * within the current window (last `windowMs` milliseconds).
   */
  addHit(key: string, now: number, windowMs: number): Promise<number>;
  /** Remove expired entries. No-op for Redis (TTL handles cleanup). */
  cleanup(windowMs: number): Promise<void>;
}

// ── In-memory store ───────────────────────────────────────────────────────────

/** Maps rate-limit key → array of request timestamps within the current window. */
export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly map = new Map<string, number[]>();

  async addHit(key: string, now: number, windowMs: number): Promise<number> {
    const cutoff = now - windowMs;
    const hits = (this.map.get(key) ?? []).filter((t) => t > cutoff);
    hits.push(now);
    this.map.set(key, hits);
    return hits.length;
  }

  async cleanup(windowMs: number): Promise<void> {
    const cutoff = Date.now() - windowMs;
    for (const [key, hits] of this.map.entries()) {
      const fresh = hits.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        this.map.delete(key);
      } else {
        this.map.set(key, fresh);
      }
    }
  }
}

// ── Redis store ───────────────────────────────────────────────────────────────

/** Redis-backed store using a sorted set per key (timestamps as scores). */
export class RedisRateLimitStore implements RateLimitStore {
  // Lazily-imported ioredis instance — avoids hard dependency at module load time.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private redis: any | null = null;

  constructor(private readonly url: string) {}

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async getClient(): Promise<any> {
    if (this.redis) return this.redis;

    try {
      const { default: Redis } = await import('ioredis');
      const client = new Redis(this.url, {
        enableOfflineQueue: false,
        lazyConnect: true,
        maxRetriesPerRequest: 1,
      });
      client.on('error', (err: Error) => {
        console.error('[rate-limiter] Redis error:', err.message);
      });
      await client.connect();
      this.redis = client;
      return client;
    } catch (err) {
      throw new Error(
        `Redis rate-limit store unavailable. Install ioredis and verify REDIS_URL connectivity: ${(err as Error).message}`,
      );
    }
  }

  async addHit(key: string, now: number, windowMs: number): Promise<number> {
    const redisKey = `d0xeddev:ratelimit:${key}`;
    const cutoff = now - windowMs;
    const ttlSec = Math.ceil(windowMs / 1000);

    const client = await this.getClient();
    const pipeline = client.pipeline();
    pipeline.zremrangebyscore(redisKey, '-inf', cutoff);
    pipeline.zadd(redisKey, now, String(now));
    pipeline.zcard(redisKey);
    pipeline.expire(redisKey, ttlSec);
    const results = await pipeline.exec();
    // results[2] is [err, count] from zcard
    const count: number = results?.[2]?.[1] ?? 1;
    return count;
  }

  async cleanup(_windowMs: number): Promise<void> {
    // Redis TTL handles expiry automatically — nothing to do here.
  }
}

// ── Active store (module-level singleton) ─────────────────────────────────────

let activeStore: RateLimitStore | null = null;

function getOrCreateStore(redisUrl?: string): RateLimitStore {
  if (activeStore) return activeStore;

  const url = redisUrl ?? process.env.REDIS_URL;
  if (url) {
    console.log('[rate-limiter] Using Redis store (REDIS_URL configured)');
    activeStore = new RedisRateLimitStore(url);
  } else {
    console.log('[rate-limiter] Using in-memory store (single-process only)');
    activeStore = new InMemoryRateLimitStore();
  }
  return activeStore;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Create rate-limit middleware with the given options.
 *
 * @param options  Configuration for the rate limiter.
 * @returns        Express `RequestHandler` that enforces the rate limit.
 */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const { windowMs, maxRequests, keyGenerator, redisUrl } = options;
  const getKey = keyGenerator ?? ((req: Request) => req.ip ?? 'unknown');
  const store = getOrCreateStore(redisUrl);

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = getKey(req);
    const now = Date.now();

    store.addHit(key, now, windowMs).then((hitCount) => {
      if (hitCount >= maxRequests) {
        const retryAfterSec = Math.ceil(windowMs / 1000);
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({
          status: 'error',
          message: `Too many requests. Please retry after ${retryAfterSec} seconds.`,
          retryAfter: retryAfterSec,
        });
        return;
      }
      next();
    }).catch((err) => {
      // Fail-open: if the store errors, allow the request through.
      console.error('[rate-limiter] Store error — allowing request (fail-open):', err?.message ?? err);
      next();
    });
  };
}

/**
 * Remove all expired entries from the active store to prevent unbounded growth.
 * Call this periodically (e.g. every minute) via `setInterval`.
 * For Redis stores this is a no-op — TTL handles cleanup automatically.
 *
 * @param windowMs  The window size used when creating rate limiters.
 *                  Entries older than this are considered expired.
 *                  Defaults to 60_000 ms.
 */
export function cleanupExpiredEntries(windowMs = 60_000): void {
  const store = getOrCreateStore();
  store.cleanup(windowMs).catch((err) => {
    console.error('[rate-limiter] Cleanup error:', err?.message ?? err);
  });
}
