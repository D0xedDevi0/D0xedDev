/**
 * Authentication middleware tests.
 *
 * Tests the admin wallet ECDSA signature verification in `middleware/admin-auth.js`
 * using the ethers.js `Wallet` helper to generate valid test signatures.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import express, { Request, Response } from 'express';
import supertest from 'supertest';
import { Wallet } from 'ethers';

// Use vi.hoisted() so the value is available inside the vi.mock() factory,
// which is hoisted to the top of the file before any other code runs.
const { HOISTED_ADMIN_WALLET } = vi.hoisted(() => ({
  // Address derived from private key 0xac0974...80 (first Hardhat default account).
  HOISTED_ADMIN_WALLET: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
}));

// Use a fixed test wallet so signatures are deterministic.
const TEST_ADMIN_PRIVATE_KEY =
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const testWallet = new Wallet(TEST_ADMIN_PRIVATE_KEY);
const TEST_ADMIN_WALLET = testWallet.address; // == HOISTED_ADMIN_WALLET

// Mock config.js — expose the test admin wallet address.
vi.mock('../config.js', () => ({
  NETWORK: 'eip155:84532',
  payTo: '0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
  ADMIN_WALLET: HOISTED_ADMIN_WALLET,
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

import { verifyAdmin } from '../middleware/admin-auth.js';

/** Build a minimal app that uses verifyAdmin on the test route. */
function buildAuthApp() {
  const app = express();
  app.use(express.json());
  app.get('/api/admin/test', (req: Request, res: Response) => {
    const result = verifyAdmin(req, res);
    if (result.valid) {
      res.json({ status: 'ok', message: 'Authenticated' });
    }
  });
  return app;
}

/**
 * Signs the admin auth message for a given path and timestamp (in seconds).
 * Replicates the message format used in middleware/admin-auth.js.
 */
async function signAdminMessage(path: string, timestampSec: number): Promise<string> {
  const message = `devio:admin:${path}:${timestampSec}`;
  return testWallet.signMessage(message);
}

describe('Admin ECDSA authentication — verifyAdmin()', () => {
  let request: ReturnType<typeof supertest>;

  beforeEach(() => {
    request = supertest(buildAuthApp());
  });

  it('returns 401 when signature is missing', async () => {
    const ts = Math.floor(Date.now() / 1000);
    const res = await request.get(`/api/admin/test?ts=${ts}`);
    expect(res.status).toBe(401);
  });

  it('returns 401 when timestamp is missing', async () => {
    const ts = Math.floor(Date.now() / 1000);
    const sig = await signAdminMessage('/test', ts);
    const res = await request.get(`/api/admin/test?sig=${sig}`);
    expect(res.status).toBe(401);
  });

  it('returns 401 when timestamp is expired (>5 min in the past)', async () => {
    const expiredTs = Math.floor(Date.now() / 1000) - 400; // 400s ago > 5 min
    const sig = await signAdminMessage('/test', expiredTs);
    const res = await request.get(`/api/admin/test?sig=${sig}&ts=${expiredTs}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/window/i);
  });

  it('returns 403 when signature is from a non-admin wallet', async () => {
    const otherWallet = Wallet.createRandom();
    const ts = Math.floor(Date.now() / 1000);
    const message = `devio:admin:/test:${ts}`;
    const sig = await otherWallet.signMessage(message);
    const res = await request.get(`/api/admin/test?sig=${sig}&ts=${ts}`);
    expect(res.status).toBe(403);
  });

  it('returns 401 when signature is malformed', async () => {
    const ts = Math.floor(Date.now() / 1000);
    const res = await request.get(`/api/admin/test?sig=not-a-valid-sig&ts=${ts}`);
    expect(res.status).toBe(401);
  });

  it('returns 200 when valid admin signature is provided', async () => {
    const ts = Math.floor(Date.now() / 1000);
    const sig = await signAdminMessage('/api/admin/test', ts);
    const res = await request.get(`/api/admin/test?sig=${encodeURIComponent(sig)}&ts=${ts}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('accepts a fresh timestamp within the 5-minute window', async () => {
    const ts = Math.floor(Date.now() / 1000) - 60; // 1 min ago — still valid
    const sig = await signAdminMessage('/api/admin/test', ts);
    const res = await request.get(`/api/admin/test?sig=${encodeURIComponent(sig)}&ts=${ts}`);
    expect(res.status).toBe(200);
  });

  it('returns 401 for future timestamp outside the 5-minute window', async () => {
    const futureTs = Math.floor(Date.now() / 1000) + 400; // 400s in the future
    const sig = await signAdminMessage('/test', futureTs);
    const res = await request.get(`/api/admin/test?sig=${encodeURIComponent(sig)}&ts=${futureTs}`);
    expect(res.status).toBe(401);
  });
});

describe('verifyAdmin message format', () => {
  it('signs canonical message devio:admin:<path>:<timestamp>', async () => {
    // Verify that the message format matches what the middleware expects.
    const path = '/api/admin/dashboard';
    const ts = Math.floor(Date.now() / 1000);
    const message = `devio:admin:${path}:${ts}`;
    const sig = await testWallet.signMessage(message);
    // Recover the signer and confirm it matches our test wallet.
    const { verifyMessage } = await import('ethers');
    const recovered = verifyMessage(message, sig);
    expect(recovered.toLowerCase()).toBe(TEST_ADMIN_WALLET.toLowerCase());
  });
});
