/**
 * x402 Payment Flow integration tests.
 *
 * Verifies that:
 *  - Protected endpoints without a payment header return 402
 *  - 402 responses contain the expected x402 payment details
 *  - Requests with a valid (mocked) payment header pass through
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import express, { Request, Response, NextFunction } from 'express';
import supertest from 'supertest';
import {
  TEST_PAYMENT_ADDRESS,
  TEST_NETWORK_CONFIG,
  MOCK_X_PAYMENT_HEADER,
} from './helpers/fixtures.js';

// Mock config before any route/middleware imports.
vi.mock('../config.js', () => ({
  NETWORK: TEST_NETWORK_CONFIG.caip2,
  payTo: TEST_PAYMENT_ADDRESS,
  ADMIN_WALLET: '0xabcdef1234567890abcdef1234567890abcdef12',
  networkConfig: TEST_NETWORK_CONFIG,
  networkType: 'testnet',
  FACILITATOR_URL: TEST_NETWORK_CONFIG.facilitator,
  cdpKey: null,
  x402Server: {},
  facilitatorClient: {},
  createAuthHeaders: vi.fn(),
  NETWORKS: {},
}));

// Mock @x402/express payment middleware — gate on X-Payment header presence.
vi.mock('@x402/express', () => ({
  paymentMiddleware: vi.fn(
    () =>
      (req: Request, res: Response, next: NextFunction) => {
        if (!req.headers['x-payment']) {
          res.status(402).json({
            x402Version: 2,
            error: 'Payment Required',
            accepts: [
              {
                scheme: 'exact',
                price: '$0.01',
                network: TEST_NETWORK_CONFIG.caip2,
                payTo: TEST_PAYMENT_ADDRESS,
              },
            ],
          });
          return;
        }
        next();
      },
  ),
  x402ResourceServer: vi.fn().mockReturnValue({ register: vi.fn().mockReturnThis() }),
}));

// Mock @x402/evm and @x402/core to avoid real scheme/client instantiation.
vi.mock('@x402/evm/exact/server', () => ({
  ExactEvmScheme: vi.fn().mockImplementation(() => ({})),
}));
vi.mock('@x402/core/server', () => ({
  HTTPFacilitatorClient: vi.fn().mockImplementation(() => ({
    verify: vi.fn().mockResolvedValue({ isValid: true }),
  })),
}));

import { x402PaymentMiddleware } from '../middleware/x402-payment.js';

/** Minimal protected endpoint used throughout these tests. */
function buildGatedApp() {
  const app = express();
  app.use(express.json());
  app.use(x402PaymentMiddleware);
  app.get('/api/hub-data', (_req: Request, res: Response) => {
    res.json({ status: 'success', data: { activeAgents: 42 } });
  });
  app.get('/api/agent-intel', (_req: Request, res: Response) => {
    res.json({ status: 'success', data: {} });
  });
  return app;
}

describe('x402 payment middleware — protected endpoints', () => {
  let request: ReturnType<typeof supertest>;

  beforeEach(() => {
    request = supertest(buildGatedApp());
  });

  it('returns 402 when no payment header is provided', async () => {
    const res = await request.get('/api/hub-data');
    expect(res.status).toBe(402);
  });

  it('402 response includes x402Version field', async () => {
    const res = await request.get('/api/hub-data');
    expect(res.body.x402Version).toBe(2);
  });

  it('402 response includes accepts array with payment details', async () => {
    const res = await request.get('/api/hub-data');
    expect(Array.isArray(res.body.accepts)).toBe(true);
    expect(res.body.accepts.length).toBeGreaterThan(0);
    const accept = res.body.accepts[0];
    expect(accept.scheme).toBe('exact');
    expect(accept.payTo).toBe(TEST_PAYMENT_ADDRESS);
    expect(accept.network).toBe(TEST_NETWORK_CONFIG.caip2);
  });

  it('402 response includes an error message', async () => {
    const res = await request.get('/api/hub-data');
    expect(res.body.error).toBeDefined();
  });

  it('passes through when X-Payment header is present', async () => {
    const res = await request
      .get('/api/hub-data')
      .set('X-Payment', MOCK_X_PAYMENT_HEADER);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
  });

  it('returns 402 for /api/agent-intel without payment', async () => {
    const res = await request.get('/api/agent-intel');
    expect(res.status).toBe(402);
  });

  it('passes /api/agent-intel when payment header is set', async () => {
    const res = await request
      .get('/api/agent-intel')
      .set('X-Payment', MOCK_X_PAYMENT_HEADER);
    expect(res.status).toBe(200);
  });
});

describe('x402 payment middleware — requests with payment header pass through', () => {
  it('allows any path when X-Payment header is present', async () => {
    const app = express();
    app.use(x402PaymentMiddleware);
    app.get('/free', (_req: Request, res: Response) => res.json({ ok: true }));
    // With X-Payment header, the (mocked) middleware passes the request through
    const res = await supertest(app)
      .get('/free')
      .set('X-Payment', MOCK_X_PAYMENT_HEADER);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});
