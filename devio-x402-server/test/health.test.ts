/**
 * Health endpoint integration tests.
 *
 * Tests GET / and GET /health on the health router without starting
 * the full server listener. Config is mocked so no real env vars are needed.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import supertest from 'supertest';

// Mock config.js before importing routes that depend on it.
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

import healthRoutes from '../routes/health.js';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(healthRoutes);
  return app;
}

describe('GET /health', () => {
  let request: ReturnType<typeof supertest>;

  beforeEach(() => {
    request = supertest(buildApp());
  });

  it('returns 200 OK', async () => {
    const res = await request.get('/health');
    expect(res.status).toBe(200);
  });

  it('returns status "ok"', async () => {
    const res = await request.get('/health');
    expect(res.body.status).toBe('ok');
  });

  it('returns uptime as a number', async () => {
    const res = await request.get('/health');
    expect(typeof res.body.uptime).toBe('number');
    expect(res.body.uptime).toBeGreaterThanOrEqual(0);
  });

  it('returns network info', async () => {
    const res = await request.get('/health');
    expect(res.body.network).toBeDefined();
    expect(typeof res.body.network).toBe('string');
  });

  it('responds in under 500ms', async () => {
    const start = Date.now();
    await request.get('/health');
    expect(Date.now() - start).toBeLessThan(500);
  });
});

describe('GET /', () => {
  let request: ReturnType<typeof supertest>;

  beforeEach(() => {
    request = supertest(buildApp());
  });

  it('returns 200 OK', async () => {
    const res = await request.get('/');
    expect(res.status).toBe(200);
  });

  it('returns server name', async () => {
    const res = await request.get('/');
    expect(res.body.name).toBe('D0xedDev Agent Hub');
  });

  it('returns version', async () => {
    const res = await request.get('/');
    expect(res.body.version).toBeDefined();
  });

  it('returns protocol as x402', async () => {
    const res = await request.get('/');
    expect(res.body.protocol).toBe('x402');
  });

  it('returns wallet address', async () => {
    const res = await request.get('/');
    expect(res.body.wallet).toBe('0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef');
  });

  it('returns endpoints map', async () => {
    const res = await request.get('/');
    expect(res.body.endpoints).toBeDefined();
    expect(typeof res.body.endpoints).toBe('object');
    expect(res.body.endpoints['GET /health']).toBeDefined();
  });

  it('includes chain info', async () => {
    const res = await request.get('/');
    expect(res.body.chain).toBe('eip155:84532');
    expect(res.body.network).toBe('Base Sepolia (Testnet)');
  });
});
