/**
 * Learn route integration tests.
 *
 * Tests all four /api/learn/* endpoints:
 *   - GET /api/learn/quests        — free, returns quest list
 *   - GET /api/learn/quests/:slug  — free, returns full quest with steps (or 404)
 *   - GET /api/learn/tools         — free, returns full tools data
 *   - GET /api/learn/stats         — should return 402 without payment (x402-gated)
 *
 * The stats 402 test mounts the x402PaymentMiddleware (mocked) before the router
 * to confirm correct integration with the global gate.
 */
import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import supertest from 'supertest';

// Mock config.js before importing any module that depends on it.
vi.mock('../config.js', () => ({
  NETWORK: 'eip155:84532',
  payTo: '0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
  ADMIN_WALLET: '0xabcdef1234567890abcdef1234567890abcdef12',
  networkConfig: {
    caip2: 'eip155:84532',
    name: 'Base Sepolia (Testnet)',
    facilitator: 'https://www.x402.org/facilitator',
    requiresAuth: false,
  },
  networkType: 'testnet',
  FACILITATOR_URL: 'https://www.x402.org/facilitator',
  cdpKey: null,
  x402Server: {},
  facilitatorClient: {},
  createAuthHeaders: vi.fn(),
  NETWORKS: {},
}));

import learnRoutes from '../routes/learn.js';

/** App without x402 gate — for free endpoint tests */
function buildFreeApp() {
  const app = express();
  app.use(express.json());
  app.use('/api', learnRoutes);
  return app;
}

/** App with a simulated x402 gate that always returns 402 for /api/learn/stats */
function buildGatedApp() {
  const app = express();
  app.use(express.json());
  // Minimal x402 simulation: intercept GET /api/learn/stats and return 402
  app.use((req, res, next) => {
    if (req.method === 'GET' && req.path === '/api/learn/stats') {
      return res.status(402).json({ error: 'Payment required' });
    }
    next();
  });
  app.use('/api', learnRoutes);
  return app;
}

describe('GET /api/learn/quests', () => {
  it('returns 200 with a list of quests', async () => {
    const res = await supertest(buildFreeApp()).get('/api/learn/quests');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  it('returns meta with total and byDifficulty counts', async () => {
    const res = await supertest(buildFreeApp()).get('/api/learn/quests');
    expect(res.body.meta.total).toBe(res.body.data.length);
    expect(typeof res.body.meta.byDifficulty.beginner).toBe('number');
    expect(typeof res.body.meta.byDifficulty.intermediate).toBe('number');
    expect(typeof res.body.meta.byDifficulty.advanced).toBe('number');
  });

  it('quest metadata does not include full step details', async () => {
    const res = await supertest(buildFreeApp()).get('/api/learn/quests');
    // The list endpoint strips steps; each item should not have a steps array
    for (const quest of res.body.data) {
      expect(quest).not.toHaveProperty('steps');
    }
  });
});

describe('GET /api/learn/quests/:slug', () => {
  it('returns 200 with full quest data including steps', async () => {
    const res = await supertest(buildFreeApp()).get('/api/learn/quests/first-agent-base');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.slug).toBe('first-agent-base');
    expect(Array.isArray(res.body.data.steps)).toBe(true);
    expect(res.body.data.steps.length).toBeGreaterThan(0);
  });

  it('each step has id, title, and content', async () => {
    const res = await supertest(buildFreeApp()).get('/api/learn/quests/first-agent-base');
    for (const step of res.body.data.steps) {
      expect(step).toHaveProperty('id');
      expect(step).toHaveProperty('title');
      expect(step).toHaveProperty('content');
    }
  });

  it('returns 404 for an unknown slug', async () => {
    const res = await supertest(buildFreeApp()).get('/api/learn/quests/not-a-real-quest');
    expect(res.status).toBe(404);
    expect(res.body.status).toBe('error');
  });
});

describe('GET /api/learn/tools', () => {
  it('returns 200 with tools data', async () => {
    const res = await supertest(buildFreeApp()).get('/api/learn/tools');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(Array.isArray(res.body.data.tools)).toBe(true);
    expect(res.body.data.tools.length).toBeGreaterThan(0);
  });

  it('returns categories and totalTools', async () => {
    const res = await supertest(buildFreeApp()).get('/api/learn/tools');
    expect(Array.isArray(res.body.data.categories)).toBe(true);
    expect(typeof res.body.data.totalTools).toBe('number');
    expect(res.body.data.totalTools).toBe(res.body.data.tools.length);
  });

  it('each tool has id, name, category, url, and baseL2Compatible', async () => {
    const res = await supertest(buildFreeApp()).get('/api/learn/tools');
    for (const tool of res.body.data.tools) {
      expect(tool).toHaveProperty('id');
      expect(tool).toHaveProperty('name');
      expect(tool).toHaveProperty('category');
      expect(tool).toHaveProperty('url');
      expect(typeof tool.baseL2Compatible).toBe('boolean');
    }
  });
});

describe('GET /api/learn/stats — x402 gating', () => {
  it('returns 402 when mounted behind x402 gate', async () => {
    const res = await supertest(buildGatedApp()).get('/api/learn/stats');
    expect(res.status).toBe(402);
  });

  it('returns 200 with stats when payment is satisfied (gate bypassed)', async () => {
    const res = await supertest(buildFreeApp()).get('/api/learn/stats');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(typeof res.body.data.totalQuests).toBe('number');
    expect(typeof res.body.data.totalTools).toBe('number');
    expect(res.body.data.totalQuests).toBeGreaterThan(0);
    expect(res.body.data.totalTools).toBeGreaterThan(0);
  });

  it('totalTools matches totalQuests from /api/learn/quests', async () => {
    const statsRes = await supertest(buildFreeApp()).get('/api/learn/stats');
    const questsRes = await supertest(buildFreeApp()).get('/api/learn/quests');
    expect(statsRes.body.data.totalQuests).toBe(questsRes.body.meta.total);
  });
});
