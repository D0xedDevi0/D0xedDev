/**
 * skills/security-framework/scripts/rate-limiter.ts
 *
 * In-memory rate limiter that returns Express-compatible middleware.
 * Supports per-IP and per-wallet rate limiting via a configurable key generator.
 *
 * TODO: Replace the in-memory store with Redis (e.g. ioredis) for multi-process /
 *       multi-instance deployments to ensure consistent rate limiting across nodes.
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
}

// ── In-memory store ───────────────────────────────────────────────────────────

/** Maps rate-limit key → array of request timestamps within the current window. */
const store = new Map<string, number[]>();

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Create rate-limit middleware with the given options.
 *
 * @param options  Configuration for the rate limiter.
 * @returns        Express `RequestHandler` that enforces the rate limit.
 */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const { windowMs, maxRequests, keyGenerator } = options;
  const getKey = keyGenerator ?? ((req: Request) => req.ip ?? 'unknown');

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = getKey(req);
    const now = Date.now();
    const cutoff = now - windowMs;

    const hits = (store.get(key) ?? []).filter((t) => t > cutoff);

    if (hits.length >= maxRequests) {
      const retryAfterSec = Math.ceil(windowMs / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        status: 'error',
        message: `Too many requests. Please retry after ${retryAfterSec} seconds.`,
        retryAfter: retryAfterSec,
      });
      return;
    }

    hits.push(now);
    store.set(key, hits);
    next();
  };
}

/**
 * Remove all expired entries from the in-memory store to prevent unbounded growth.
 * Call this periodically (e.g. every minute) via `setInterval`.
 *
 * @param windowMs  The window size used when creating rate limiters.
 *                  Entries older than this are considered expired.
 *                  Defaults to 60_000 ms.
 */
export function cleanupExpiredEntries(windowMs = 60_000): void {
  const cutoff = Date.now() - windowMs;
  for (const [key, hits] of store.entries()) {
    const fresh = hits.filter((t) => t > cutoff);
    if (fresh.length === 0) {
      store.delete(key);
    } else {
      store.set(key, fresh);
    }
  }
}
