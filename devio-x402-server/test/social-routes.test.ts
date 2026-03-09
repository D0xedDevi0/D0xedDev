import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import supertest from 'supertest';

const rateState = vi.hoisted(() => ({ allow: true }));

vi.mock('../middleware/rate-limit.js', () => ({
  checkRateLimit: vi.fn(() => rateState.allow),
}));

vi.mock('fs/promises', () => ({
  readFile: vi.fn(),
}));

vi.mock('../../skills/social-engine/scripts/content-generator.js', () => ({
  generateTweet: vi.fn(),
}));

import { readFile } from 'fs/promises';
import { generateTweet } from '../../skills/social-engine/scripts/content-generator.js';
import socialRoutes from '../routes/social.js';

function buildApp() {
  const app = express();
  app.use('/api', socialRoutes);
  return app;
}

describe('social routes', () => {
  beforeEach(() => {
    rateState.allow = true;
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
});
