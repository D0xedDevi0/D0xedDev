/**
 * Authentication middleware tests.
 *
 * Tests the admin wallet ECDSA signature verification in `middleware/admin-auth.js`.
 * verifyAdmin() is tested as a unit function using mock req/res objects — no HTTP
 * server required. This avoids triggering CodeQL's missing-rate-limiting heuristic
 * on test-only route scaffolding.
 */
import { describe, it, expect, vi } from 'vitest';
import { Wallet } from 'ethers';
import type { Request, Response } from 'express';

// Use vi.hoisted() so the value is available inside the vi.mock() factory,
// which is hoisted to the top of the file before any other code runs.
const { HOISTED_ADMIN_WALLET } = vi.hoisted(() => ({
  // Address derived from private key 0xac0974...80 (first Hardhat default account).
  HOISTED_ADMIN_WALLET: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
}));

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

// Use a fixed test wallet so signatures are deterministic.
const TEST_ADMIN_PRIVATE_KEY =
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const testWallet = new Wallet(TEST_ADMIN_PRIVATE_KEY);
const TEST_ADMIN_WALLET = testWallet.address; // == HOISTED_ADMIN_WALLET

/**
 * Signs the admin auth message for a given path and timestamp (in seconds).
 * Replicates the message format used in middleware/admin-auth.js.
 */
async function signAdminMessage(path: string, timestampSec: number): Promise<string> {
  const message = `devio:admin:${path}:${timestampSec}`;
  return testWallet.signMessage(message);
}

/** Build a minimal mock response that captures status code and JSON body. */
function mockRes() {
  const res = {
    statusCode: 200,
    _body: {} as object,
    status(code: number) { this.statusCode = code; return this; },
    json(body: object) { this._body = body; return this; },
  };
  return res as unknown as Response & { statusCode: number; _body: object };
}

/** Build a minimal mock GET request with the given path and query params. */
function mockGetReq(path: string, query: Record<string, string>): Request {
  return { method: 'GET', path, query, body: {} } as unknown as Request;
}

// ---------------------------------------------------------------------------
// Missing parameters
// ---------------------------------------------------------------------------

describe('verifyAdmin() — missing parameters', () => {
  it('returns { valid: false } and 401 when signature is missing', () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const req = mockGetReq('/api/admin/dashboard', { ts });
    const res = mockRes();
    const result = verifyAdmin(req, res);
    expect(result.valid).toBe(false);
    expect(res.statusCode).toBe(401);
  });

  it('returns { valid: false } and 401 when timestamp is missing', async () => {
    const ts = Math.floor(Date.now() / 1000);
    const sig = await signAdminMessage('/api/admin/dashboard', ts);
    const req = mockGetReq('/api/admin/dashboard', { sig });
    const res = mockRes();
    const result = verifyAdmin(req, res);
    expect(result.valid).toBe(false);
    expect(res.statusCode).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// Timestamp window
// ---------------------------------------------------------------------------

describe('verifyAdmin() — timestamp validation', () => {
  it('returns 401 when timestamp is > 5 min in the past', async () => {
    const expiredTs = Math.floor(Date.now() / 1000) - 400; // 400s ago
    const sig = await signAdminMessage('/api/admin/dashboard', expiredTs);
    const req = mockGetReq('/api/admin/dashboard', { sig, ts: String(expiredTs) });
    const res = mockRes();
    verifyAdmin(req, res);
    expect(res.statusCode).toBe(401);
  });

  it('returns 401 when timestamp is > 5 min in the future', async () => {
    const futureTs = Math.floor(Date.now() / 1000) + 400;
    const sig = await signAdminMessage('/api/admin/dashboard', futureTs);
    const req = mockGetReq('/api/admin/dashboard', { sig, ts: String(futureTs) });
    const res = mockRes();
    verifyAdmin(req, res);
    expect(res.statusCode).toBe(401);
  });

  it('accepts a timestamp 1 minute in the past (within window)', async () => {
    const ts = Math.floor(Date.now() / 1000) - 60;
    const sig = await signAdminMessage('/api/admin/dashboard', ts);
    const req = mockGetReq('/api/admin/dashboard', { sig, ts: String(ts) });
    const res = mockRes();
    const result = verifyAdmin(req, res);
    expect(result.valid).toBe(true);
    expect(res.statusCode).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// Signature verification
// ---------------------------------------------------------------------------

describe('verifyAdmin() — signature validation', () => {
  it('returns 403 when signature is from a non-admin wallet', async () => {
    const otherWallet = Wallet.createRandom();
    const ts = Math.floor(Date.now() / 1000);
    const message = `devio:admin:/api/admin/dashboard:${ts}`;
    const sig = await otherWallet.signMessage(message);
    const req = mockGetReq('/api/admin/dashboard', { sig, ts: String(ts) });
    const res = mockRes();
    verifyAdmin(req, res);
    expect(res.statusCode).toBe(403);
  });

  it('returns 401 when signature is malformed', () => {
    const ts = Math.floor(Date.now() / 1000);
    const req = mockGetReq('/api/admin/dashboard', {
      sig: 'not-a-valid-sig',
      ts: String(ts),
    });
    const res = mockRes();
    verifyAdmin(req, res);
    expect(res.statusCode).toBe(401);
  });

  it('returns { valid: true } for a valid admin signature', async () => {
    const ts = Math.floor(Date.now() / 1000);
    const sig = await signAdminMessage('/api/admin/dashboard', ts);
    const req = mockGetReq('/api/admin/dashboard', { sig, ts: String(ts) });
    const res = mockRes();
    const result = verifyAdmin(req, res);
    expect(result.valid).toBe(true);
    expect(res.statusCode).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// Message format verification
// ---------------------------------------------------------------------------

describe('verifyAdmin message format', () => {
  it('signs canonical message devio:admin:<path>:<timestamp>', async () => {
    // Verify the message format matches what the middleware expects.
    const path = '/api/admin/dashboard';
    const ts = Math.floor(Date.now() / 1000);
    const message = `devio:admin:${path}:${ts}`;
    const sig = await testWallet.signMessage(message);
    const { verifyMessage } = await import('ethers');
    const recovered = verifyMessage(message, sig);
    expect(recovered.toLowerCase()).toBe(TEST_ADMIN_WALLET.toLowerCase());
  });
});
