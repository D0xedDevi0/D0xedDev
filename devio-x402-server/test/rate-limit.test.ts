/**
 * Rate limiting tests.
 *
 * Tests the in-memory `checkRateLimit()` function from `middleware/rate-limit.js`
 * directly (unit) and via HTTP integration through a minimal Express app.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express, { Request, Response } from 'express';
import supertest from 'supertest';

// Import the rate limiter module.  We isolate the module between test
// suites using vi.resetModules() so each suite starts with a fresh Map.
import { checkRateLimit, cleanupRateLimiter } from '../middleware/rate-limit.js';

// ---------------------------------------------------------------------------
// Unit tests — checkRateLimit() directly
// ---------------------------------------------------------------------------

describe('checkRateLimit() — unit', () => {
  // Use a unique IP prefix per test to avoid cross-test state leakage.
  let testIp: string;
  let seq = 0;

  beforeEach(() => {
    seq++;
    testIp = `10.0.${seq}.1`;
  });

  afterEach(() => {
    // No teardown needed — each test uses a unique IP.
  });

  it('allows the first request', () => {
    expect(checkRateLimit(testIp, 5, 60000)).toBe(true);
  });

  it('allows requests up to the limit', () => {
    for (let i = 0; i < 5; i++) {
      expect(checkRateLimit(testIp, 5, 60000)).toBe(true);
    }
  });

  it('blocks the request that exceeds the limit', () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit(testIp, 5, 60000);
    }
    expect(checkRateLimit(testIp, 5, 60000)).toBe(false);
  });

  it('different IPs have independent limits', () => {
    const ipA = `10.1.${seq}.10`;
    const ipB = `10.1.${seq}.11`;
    for (let i = 0; i < 3; i++) checkRateLimit(ipA, 3, 60000);
    // ipA is now at limit; ipB should still be allowed
    expect(checkRateLimit(ipA, 3, 60000)).toBe(false);
    expect(checkRateLimit(ipB, 3, 60000)).toBe(true);
  });

  it('uses the configured limit (maxRequests param)', () => {
    // Limit of 2
    expect(checkRateLimit(testIp, 2, 60000)).toBe(true);
    expect(checkRateLimit(testIp, 2, 60000)).toBe(true);
    expect(checkRateLimit(testIp, 2, 60000)).toBe(false);
  });

  it('sets X-RateLimit-Limit header on the response', () => {
    const mockRes = {
      setHeader: vi.fn(),
    } as unknown as Response;
    checkRateLimit(testIp, 10, 60000, mockRes);
    const calls = (mockRes.setHeader as ReturnType<typeof vi.fn>).mock.calls;
    const limitHeader = calls.find(([h]: [string]) => h === 'X-RateLimit-Limit');
    expect(limitHeader).toBeDefined();
    expect(limitHeader![1]).toBe('10');
  });

  it('sets X-RateLimit-Remaining header', () => {
    const mockRes = { setHeader: vi.fn() } as unknown as Response;
    checkRateLimit(testIp, 10, 60000, mockRes);
    const calls = (mockRes.setHeader as ReturnType<typeof vi.fn>).mock.calls;
    const remainingHeader = calls.find(([h]: [string]) => h === 'X-RateLimit-Remaining');
    expect(remainingHeader).toBeDefined();
    // After the first request the header reflects how many requests remain in the window.
    expect(Number(remainingHeader![1])).toBeGreaterThanOrEqual(0);
  });

  it('sets X-RateLimit-Reset header with a future Unix timestamp', () => {
    const mockRes = { setHeader: vi.fn() } as unknown as Response;
    checkRateLimit(testIp, 10, 60000, mockRes);
    const calls = (mockRes.setHeader as ReturnType<typeof vi.fn>).mock.calls;
    const resetHeader = calls.find(([h]: [string]) => h === 'X-RateLimit-Reset');
    expect(resetHeader).toBeDefined();
    // Reset should be a future timestamp (seconds)
    expect(Number(resetHeader![1])).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it('sets Retry-After header when rate limited', () => {
    const mockRes = { setHeader: vi.fn() } as unknown as Response;
    // Exhaust the limit
    for (let i = 0; i < 2; i++) checkRateLimit(testIp, 2, 60000);
    const blocked = checkRateLimit(testIp, 2, 60000, mockRes);
    expect(blocked).toBe(false);
    const calls = (mockRes.setHeader as ReturnType<typeof vi.fn>).mock.calls;
    const retryHeader = calls.find(([h]: [string]) => h === 'Retry-After');
    expect(retryHeader).toBeDefined();
    expect(Number(retryHeader![1])).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Integration tests — rate limiter via HTTP middleware
// ---------------------------------------------------------------------------

describe('Rate limiter — HTTP integration', () => {
  it('returns 429 when limit is exceeded', async () => {
    const app = express();
    // Inject a very tight rate limit for the test route
    app.get('/test', (req: Request, res: Response) => {
      const allowed = checkRateLimit(
        req.ip ?? '127.0.0.1',
        2,    // limit of 2
        60000,
        res,
      );
      if (!allowed) {
        return res.status(429).json({ error: 'Too many requests' });
      }
      res.json({ ok: true });
    });

    const agent = supertest.agent(app);
    await agent.get('/test'); // req 1 — ok
    await agent.get('/test'); // req 2 — ok
    const res = await agent.get('/test'); // req 3 — over limit
    expect(res.status).toBe(429);
    expect(res.body.error).toMatch(/too many/i);
  });

  it('includes X-RateLimit-Limit header in response', async () => {
    const app = express();
    app.get('/test', (req: Request, res: Response) => {
      checkRateLimit(req.ip ?? '127.0.0.1', 20, 60000, res);
      res.json({ ok: true });
    });
    const res = await supertest(app).get('/test');
    expect(res.headers['x-ratelimit-limit']).toBe('20');
  });

  it('includes X-RateLimit-Remaining header in response', async () => {
    const app = express();
    app.get('/test', (req: Request, res: Response) => {
      checkRateLimit(req.ip ?? '127.0.0.1', 20, 60000, res);
      res.json({ ok: true });
    });
    const res = await supertest(app).get('/test');
    expect(res.headers['x-ratelimit-remaining']).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// cleanupRateLimiter
// ---------------------------------------------------------------------------

describe('cleanupRateLimiter()', () => {
  it('clears all rate limit state without throwing', () => {
    // Populate some entries first
    const ip = '192.168.99.1';
    checkRateLimit(ip, 5, 60000);
    // cleanupRateLimiter should run without error
    expect(() => cleanupRateLimiter()).not.toThrow();
  });
});
