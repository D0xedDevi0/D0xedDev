/**
 * 🛡️ Rate Limiter — bounded, TTL-cleaned, with standard rate-limit headers.
 *
 * Design decisions:
 *   - In-memory Map (no Redis needed at VPS scale)
 *   - Bounded: rejects new IPs once MAX_MAP_SIZE is reached (OOM-safe under DDoS)
 *   - TTL cleanup: expired entries are purged every CLEANUP_INTERVAL_MS
 *   - Sends Retry-After + X-RateLimit-* headers when `res` is provided
 */

const MAX_MAP_SIZE = 10_000; // max tracked IPs — prevents OOM under DDoS
const CLEANUP_INTERVAL_MS = 60_000; // run cleanup every 60 seconds

/** @type {Map<string, number[]>} ip → array of request timestamps */
const rateLimitWindows = new Map();

// --- TTL-based background cleanup ---
// Removes entries whose youngest hit is older than the default window.
// This is a best-effort cleanup; individual windows may vary, so we use the
// longest plausible window (5 minutes) to avoid prematurely evicting slow keys.
const CLEANUP_MAX_WINDOW_MS = 5 * 60 * 1000;

const _cleanupTimer = setInterval(() => {
  const cutoff = Date.now() - CLEANUP_MAX_WINDOW_MS;
  for (const [ip, hits] of rateLimitWindows) {
    if (hits.length === 0 || hits[hits.length - 1] < cutoff) {
      rateLimitWindows.delete(ip);
    }
  }
}, CLEANUP_INTERVAL_MS);

// Don't block process exit for the cleanup interval.
if (_cleanupTimer.unref) _cleanupTimer.unref();

/**
 * Check whether the given IP is within its rate limit window.
 *
 * @param {string}                   ip          - Client IP address
 * @param {number}                   maxRequests - Max allowed requests per window (default 20)
 * @param {number}                   windowMs    - Window size in ms (default 60,000)
 * @param {import('express').Response|null} [res] - If provided, rate-limit response headers are set
 * @returns {boolean} true = request allowed, false = rate limited
 */
export function checkRateLimit(ip, maxRequests = 20, windowMs = 60000, res = null) {
  const now = Date.now();
  const cutoff = now - windowMs;
  const hits = (rateLimitWindows.get(ip) || []).filter((t) => t > cutoff);

  const remaining = Math.max(0, maxRequests - hits.length);
  // Reset time = end of the oldest hit's window (or now if no hits yet)
  const resetTime = hits.length > 0 ? Math.ceil((hits[0] + windowMs) / 1000) : Math.ceil((now + windowMs) / 1000);

  if (res) {
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, remaining - 1)));
    res.setHeader('X-RateLimit-Reset', String(resetTime));
  }

  if (hits.length >= maxRequests) {
    // 🛡️ Rate limited — tell the client when to retry
    if (res) {
      const retryAfterSec = Math.ceil((hits[0] + windowMs - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      res.setHeader('X-RateLimit-Remaining', '0');
    }
    return false;
  }

  // New IP: check map size cap before inserting to prevent OOM under DDoS
  if (!rateLimitWindows.has(ip) && rateLimitWindows.size >= MAX_MAP_SIZE) {
    // Map is full — reject new IPs until cleanup frees space
    if (res) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      res.setHeader('X-RateLimit-Remaining', '0');
    }
    return false;
  }

  hits.push(now);
  rateLimitWindows.set(ip, hits);
  return true;
}

/**
 * Stop the background cleanup timer and clear all rate-limit state.
 * Call this during graceful server shutdown.
 */
export function cleanupRateLimiter() {
  clearInterval(_cleanupTimer);
  rateLimitWindows.clear();
  console.log('🛡️ Rate limiter cleaned up.');
}
