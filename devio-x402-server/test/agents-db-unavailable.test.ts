import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import supertest from 'supertest';

const prismaMock = vi.hoisted(() => ({
  prisma: {
    agent: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
  },
}));

vi.mock('../lib/prisma.js', () => ({ default: prismaMock.prisma }));
vi.mock('../middleware/rate-limit.js', () => ({ checkRateLimit: vi.fn(() => true) }));
vi.mock('../lib/security-utils.js', () => ({
  validateAgentRegistration: vi.fn().mockReturnValue({ valid: true, errors: [] }),
  validateEthAddress: vi.fn().mockReturnValue(true),
  logMutation: vi.fn(),
  logSecurityEvent: vi.fn(),
}));
vi.mock('../lib/agent-payout.js', () => ({
  recordPaymentAndPayout: vi.fn().mockResolvedValue(undefined),
  getAgentEarnings: vi.fn().mockResolvedValue(null),
}));

import agentRoutes from '../routes/agents.js';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api', agentRoutes);
  return app;
}

describe('GET /api/agents database-unavailable behavior', () => {
  beforeEach(() => {
    prismaMock.prisma.agent.findMany.mockReset();
    prismaMock.prisma.agent.findUnique.mockReset();
  });

  it('returns an empty public list instead of 500 when the database is unavailable', async () => {
    prismaMock.prisma.agent.findMany.mockRejectedValueOnce(
      new Error('Database unavailable: DATABASE_URL is not configured'),
    );

    const res = await supertest(buildApp()).get('/api/agents');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: 'success',
      data: [],
      degraded: true,
      reason: 'database_unavailable',
    });
  });

  it('returns 404 instead of 500 for profile lookup when the database is unavailable', async () => {
    prismaMock.prisma.agent.findUnique.mockRejectedValueOnce(
      new Error('Database unavailable: DATABASE_URL is not configured'),
    );

    const res = await supertest(buildApp()).get('/api/agents/missing/profile');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ status: 'error', message: 'Agent not found.' });
  });

  it('serves public subsystem status instead of treating "status" as an agent id', async () => {
    prismaMock.prisma.agent.findMany.mockRejectedValueOnce(
      new Error('Database unavailable: DATABASE_URL is not configured'),
    );
    prismaMock.prisma.agent.findUnique.mockRejectedValueOnce(
      new Error('Database unavailable: DATABASE_URL is not configured'),
    );

    const res = await supertest(buildApp()).get('/api/agents/status');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      subsystems: {
        x402Server: {
          name: 'x402 Server',
          status: 'running',
        },
      },
    });
    expect(prismaMock.prisma.agent.findMany).not.toHaveBeenCalled();
    expect(prismaMock.prisma.agent.findUnique).not.toHaveBeenCalled();
  });
});
