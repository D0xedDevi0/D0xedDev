import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import supertest from 'supertest';

const state = vi.hoisted(() => ({ allow: true }));

vi.mock('../middleware/rate-limit.js', () => ({
  checkRateLimit: vi.fn(() => state.allow),
}));

vi.mock('ethers', () => ({
  verifyMessage: vi.fn(() => '0x1111111111111111111111111111111111111111'),
}));

const prismaMock = vi.hoisted(() => ({
  prisma: {
    task: {
      count: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    agent: {
      findUnique: vi.fn(),
    },
  },
}));

vi.mock('../lib/prisma.js', () => ({ default: prismaMock.prisma }));
vi.mock('../lib/multi-agent/router.js', () => ({ routeTask: vi.fn() }));
vi.mock('../lib/multi-agent/schema.js', () => ({
  validateHandoffRequest: vi.fn(() => ({ valid: true, errors: [] })),
}));
vi.mock('../lib/multi-agent/state-store.js', () => ({
  createTask: vi.fn(),
  applyHandoff: vi.fn(),
}));
vi.mock('../lib/multi-agent/webhook.js', () => ({
  notifyAgent: vi.fn(() => Promise.resolve()),
}));

import { routeTask } from '../lib/multi-agent/router.js';
import { createTask, applyHandoff } from '../lib/multi-agent/state-store.js';
import tasksRoutes, { getTaskCount } from '../routes/tasks.js';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.get('/api/tasks/count', getTaskCount);
  app.use('/api', tasksRoutes);
  return app;
}

describe('tasks routes', () => {
  beforeEach(() => {
    state.allow = true;
    vi.mocked(routeTask).mockReset();
    vi.mocked(createTask).mockReset();
    vi.mocked(applyHandoff).mockReset();
    prismaMock.prisma.task.count.mockReset();
    prismaMock.prisma.task.findMany.mockReset();
    prismaMock.prisma.task.findUnique.mockReset();
    prismaMock.prisma.agent.findUnique.mockReset();
  });

  it('GET /api/tasks/count returns summarized counts', async () => {
    prismaMock.prisma.task.count
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(5);

    const res = await supertest(buildApp()).get('/api/tasks/count');
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(15);
  });

  it('POST /api/tasks validates required title', async () => {
    const res = await supertest(buildApp()).post('/api/tasks').send({ capability_required: 'analysis', requester_wallet: '0xabc' });
    expect(res.status).toBe(400);
  });

  it('POST /api/tasks creates and routes task', async () => {
    vi.mocked(routeTask).mockResolvedValueOnce({ id: 'a1', name: 'Agent1' });
    vi.mocked(createTask).mockResolvedValueOnce({ id: 't1', assigned_agent: { id: 'a1', endpoint_url: 'https://agent' } });

    const res = await supertest(buildApp()).post('/api/tasks').send({
      title: 'Task',
      description: 'Desc',
      capability_required: 'analysis',
      requester_wallet: '0xabc',
    });

    expect(res.status).toBe(201);
    expect(routeTask).toHaveBeenCalledWith('analysis');
    expect(createTask).toHaveBeenCalled();
  });

  it('GET /api/tasks validates status filter', async () => {
    const res = await supertest(buildApp()).get('/api/tasks?status=wrong');
    expect(res.status).toBe(400);
  });

  it('GET /api/tasks returns paginated task list', async () => {
    prismaMock.prisma.task.findMany.mockResolvedValueOnce([{ id: 't1' }]);
    prismaMock.prisma.task.count.mockResolvedValueOnce(1);
    const res = await supertest(buildApp()).get('/api/tasks?page=1&limit=10');
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(1);
  });

  it('GET /api/tasks/:id returns 404 for missing task', async () => {
    prismaMock.prisma.task.findUnique.mockResolvedValueOnce(null);
    const res = await supertest(buildApp()).get('/api/tasks/missing');
    expect(res.status).toBe(404);
  });

  it('PATCH /api/tasks/:id/handoff returns 429 when rate limited', async () => {
    state.allow = false;
    const res = await supertest(buildApp()).patch('/api/tasks/t1/handoff').send({});
    expect(res.status).toBe(429);
  });

  it('PATCH /api/tasks/:id/handoff returns 401 for old timestamp', async () => {
    const oldTs = Math.floor(Date.now() / 1000) - 1000;
    const res = await supertest(buildApp())
      .patch('/api/tasks/t1/handoff')
      .send({ type: 'status', agent_id: 'a1', payload: {}, signature: '0xsig', timestamp: oldTs });
    expect(res.status).toBe(401);
  });

  it('PATCH /api/tasks/:id/handoff returns success on valid handoff', async () => {
    const nowTs = Math.floor(Date.now() / 1000);
    prismaMock.prisma.task.findUnique.mockResolvedValueOnce({
      id: 't1',
      assigned_agent: { wallet: '0x1111111111111111111111111111111111111111' },
    });
    vi.mocked(applyHandoff).mockResolvedValueOnce({ id: 't1', assigned_agent: null });

    const res = await supertest(buildApp())
      .patch('/api/tasks/t1/handoff')
      .send({ type: 'status', agent_id: 'a1', payload: {}, signature: '0xsig', timestamp: nowTs });

    expect(res.status).toBe(200);
    expect(applyHandoff).toHaveBeenCalled();
  });
});
