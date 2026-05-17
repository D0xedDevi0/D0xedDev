import { describe, expect, it, vi } from 'vitest';
import express from 'express';
import supertest from 'supertest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    agent: {
      findFirst: vi.fn().mockResolvedValue(null),
    },
  },
}));

vi.mock('../lib/prisma.js', () => ({ default: prismaMock }));
vi.mock('../lib/token-pricing.js', () => ({
  getDEVIOPrice: vi.fn().mockResolvedValue(0.01),
  calculateDEVIOAmount: vi.fn().mockResolvedValue(100),
}));
vi.mock('../lib/token-payment.js', () => ({
  verifyUSDCTransfer: vi.fn().mockResolvedValue(true),
  verifyDEVIOTransfer: vi.fn().mockResolvedValue(true),
}));
vi.mock('../lib/agent-payout.js', () => ({
  recordPaymentAndPayout: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../lib/flywheel-client.js', () => ({
  triggerBurn: vi.fn().mockResolvedValue({ dryRun: true }),
}));

describe('payment routes startup compatibility', () => {
  it('registers pricing wildcard route without throwing under Express 5', async () => {
    const { default: paymentRoutes } = await import('../routes/payments.js');
    const app = express();
    app.use('/api', paymentRoutes);

    const response = await supertest(app).get('/api/pricing/analyze');

    expect([200, 404, 500]).toContain(response.status);
    expect(response.status).not.toBe(500);
  });

  it('captures nested priced endpoint paths', async () => {
    const { default: paymentRoutes } = await import('../routes/payments.js');
    const app = express();
    app.use('/api', paymentRoutes);

    const response = await supertest(app).get('/api/pricing/agents/abc/profile');

    expect(response.status).toBe(404);
    expect(response.body.message).toBe('Endpoint not found in pricing table.');
  });
});
