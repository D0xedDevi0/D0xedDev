import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import supertest from 'supertest';

const rateState = vi.hoisted(() => ({ allow: true }));

vi.mock('../middleware/rate-limit.js', () => ({
  checkRateLimit: vi.fn(() => rateState.allow),
}));

vi.mock('fs/promises', () => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
}));

vi.mock('../../skills/social-engine/scripts/content-generator.js', () => ({
  generateTweet: vi.fn(),
}));

const killSwitchState = vi.hoisted(() => ({
  killed: false,
  killedAt: null as string | null,
}));

vi.mock('../../skills/social-engine/scripts/kill-switch.js', () => ({
  killSwitch: {
    kill: vi.fn(async () => {
      killSwitchState.killed = true;
      killSwitchState.killedAt = new Date().toISOString();
    }),
    revive: vi.fn(async () => {
      killSwitchState.killed = false;
      killSwitchState.killedAt = null;
    }),
    isKilled: vi.fn(async () => killSwitchState.killed),
    getStatus: vi.fn(async () => ({
      killed: killSwitchState.killed,
      killedAt: killSwitchState.killedAt,
    })),
  },
}));

const cbState = vi.hoisted(() => ({
  tripped: false,
  consecutiveBlocks: 0,
  trippedAt: null as string | null,
}));

vi.mock('../../skills/social-engine/scripts/circuit-breaker.js', () => ({
  circuitBreaker: {
    reset: vi.fn(async () => {
      cbState.tripped = false;
      cbState.consecutiveBlocks = 0;
      cbState.trippedAt = null;
    }),
    getStatus: vi.fn(async () => ({
      tripped: cbState.tripped,
      consecutiveBlocks: cbState.consecutiveBlocks,
      threshold: 5,
      trippedAt: cbState.trippedAt,
    })),
  },
}));

vi.mock('ethers', () => ({
  verifyMessage: vi.fn(() => '0xAdminWallet123'),
}));

import { readFile } from 'fs/promises';
import { generateTweet } from '../../skills/social-engine/scripts/content-generator.js';
import socialRoutes from '../routes/social.js';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api', socialRoutes);
  return app;
}

describe('social routes', () => {
  beforeEach(() => {
    rateState.allow = true;
    killSwitchState.killed = false;
    killSwitchState.killedAt = null;
    cbState.tripped = false;
    cbState.consecutiveBlocks = 0;
    cbState.trippedAt = null;
    vi.mocked(readFile).mockReset();
    vi.mocked(generateTweet).mockReset();
  });

  it('GET /api/social/analytics returns computed analytics', async () => {
    const now = new Date().toISOString();
    vi.mocked(readFile).mockResolvedValueOnce(JSON.stringify([
      { postedAt: now, style: 'alpha', dryRun: false, engagement: { likes: 10, retweets: 3 } },
      { postedAt: now, style: 'shitpost', dryRun: true, engagement: { likes: 5, retweets: 1 } },
    ]));

    const res = await supertest(buildApp()).get('/api/social/analytics');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.overview.totalPosts).toBe(2);
    expect(res.body.data.styleBreakdown.alpha).toBe(1);
    expect(res.body.data.topPosts.length).toBeGreaterThan(0);
  });

  it('GET /api/social/analytics falls back when file read fails', async () => {
    vi.mocked(readFile).mockRejectedValueOnce(new Error('missing file'));
    const res = await supertest(buildApp()).get('/api/social/analytics');
    expect(res.status).toBe(200);
    expect(res.body.data.overview.totalPosts).toBe(0);
  });

  it('GET /api/social/analytics returns 429 when rate limited', async () => {
    rateState.allow = false;
    const res = await supertest(buildApp()).get('/api/social/analytics');
    expect(res.status).toBe(429);
  });

  it('GET /api/social/generate returns 400 for invalid style', async () => {
    const res = await supertest(buildApp()).get('/api/social/generate?style=invalid');
    expect(res.status).toBe(400);
  });

  it('GET /api/social/generate returns 422 when content filter blocks tweet', async () => {
    vi.mocked(generateTweet).mockResolvedValueOnce(null);
    const res = await supertest(buildApp()).get('/api/social/generate?style=alpha&topic=test');
    expect(res.status).toBe(422);
  });

  it('GET /api/social/generate returns generated tweet', async () => {
    vi.mocked(generateTweet).mockResolvedValueOnce({ text: 'Hello Base' });
    const res = await supertest(buildApp()).get('/api/social/generate?style=alpha&topic=base');
    expect(res.status).toBe(200);
    expect(res.body.data.text).toBe('Hello Base');
    expect(res.body.data.charCount).toBe(10);
  });

  it('GET /api/social/generate returns 500 on generator error', async () => {
    vi.mocked(generateTweet).mockRejectedValueOnce(new Error('boom'));
    const res = await supertest(buildApp()).get('/api/social/generate?style=alpha');
    expect(res.status).toBe(500);
  });

  // ─── Kill / Revive / Status endpoint tests ────────────────────────────────

  describe('POST /api/social/kill', () => {
    it('returns 403 when signature is missing', async () => {
      const res = await supertest(buildApp())
        .post('/api/social/kill')
        .send({});
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/Missing/i);
    });

    it('returns 403 when ADMIN_WALLET is not configured', async () => {
      const res = await supertest(buildApp())
        .post('/api/social/kill')
        .send({ signature: '0xabc', timestamp: Date.now() });
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/ADMIN_WALLET/);
    });

    it('activates kill switch with valid admin signature', async () => {
      process.env.ADMIN_WALLET = '0xAdminWallet123';
      const res = await supertest(buildApp())
        .post('/api/social/kill')
        .send({ signature: '0xabc123', timestamp: Date.now() });
      expect(res.status).toBe(200);
      expect(res.body.message).toMatch(/Kill switch activated/);
      expect(res.body.data.killed).toBe(true);
      delete process.env.ADMIN_WALLET;
    });

    it('returns 403 for expired timestamp (replay protection)', async () => {
      process.env.ADMIN_WALLET = '0xAdminWallet123';
      const expiredTs = Date.now() - 6 * 60 * 1000; // 6 minutes ago
      const res = await supertest(buildApp())
        .post('/api/social/kill')
        .send({ signature: '0xabc123', timestamp: expiredTs });
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/expired/i);
      delete process.env.ADMIN_WALLET;
    });

    it('returns 403 for future timestamp', async () => {
      process.env.ADMIN_WALLET = '0xAdminWallet123';
      const futureTs = Date.now() + 60 * 1000;
      const res = await supertest(buildApp())
        .post('/api/social/kill')
        .send({ signature: '0xabc123', timestamp: futureTs });
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/future/i);
      delete process.env.ADMIN_WALLET;
    });
  });

  describe('POST /api/social/revive', () => {
    it('deactivates kill switch and resets circuit breaker with valid admin signature', async () => {
      process.env.ADMIN_WALLET = '0xAdminWallet123';
      killSwitchState.killed = true;
      killSwitchState.killedAt = new Date().toISOString();
      const res = await supertest(buildApp())
        .post('/api/social/revive')
        .send({ signature: '0xabc123', timestamp: Date.now() });
      expect(res.status).toBe(200);
      expect(res.body.message).toMatch(/deactivated/);
      expect(res.body.data.killSwitch.killed).toBe(false);
      expect(res.body.data.circuitBreaker.tripped).toBe(false);
      delete process.env.ADMIN_WALLET;
    });

    it('returns 403 when signature is missing', async () => {
      const res = await supertest(buildApp())
        .post('/api/social/revive')
        .send({});
      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/social/status', () => {
    it('returns current social engine status', async () => {
      vi.mocked(readFile).mockRejectedValueOnce(new Error('no file'));
      const res = await supertest(buildApp()).get('/api/social/status');
      expect(res.status).toBe(200);
      expect(res.body.data.killSwitch).toBeDefined();
      expect(res.body.data.circuitBreaker).toBeDefined();
      expect(res.body.data.posting).toBeDefined();
      expect(res.body.data.killSwitch.killed).toBe(false);
    });

    it('degrades instead of 500ing when runtime social modules are unavailable', async () => {
      vi.resetModules();
      vi.doMock('../../skills/social-engine/scripts/kill-switch.js', () => ({
        killSwitch: {
          getStatus: vi.fn(async () => {
            const error = new Error('Cannot find module \'/app/skills/social-engine/scripts/kill-switch.js\'');
            (error as Error & { code: string }).code = 'ERR_MODULE_NOT_FOUND';
            throw error;
          }),
        },
      }));

      const { default: isolatedRoutes } = await import('../routes/social.js');
      const app = express();
      app.use(express.json());
      app.use('/api', isolatedRoutes);

      const res = await supertest(app).get('/api/social/status');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('degraded');
      expect(res.body.data.degraded).toBe(true);
      expect(res.body.data.reason).toBe('social_runtime_unavailable');
      expect(res.body.data.killSwitch.killed).toBe(true);
      expect(res.body.data.circuitBreaker.tripped).toBe(true);
      vi.doUnmock('../../skills/social-engine/scripts/kill-switch.js');
      vi.resetModules();
    });

    it('returns 429 when rate limited', async () => {
      rateState.allow = false;
      const res = await supertest(buildApp()).get('/api/social/status');
      expect(res.status).toBe(429);
    });
  });
});
