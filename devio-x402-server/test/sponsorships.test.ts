import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import supertest from 'supertest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    sponsorshipSubmission: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockImplementation(async ({ data }) => ({
        id: 'submission-1',
        submitted_at: new Date('2026-05-15T00:00:00.000Z'),
        ...data,
      })),
    },
  },
}));

vi.mock('../lib/prisma.js', () => ({ default: prismaMock }));

import sponsorshipRoutes from '../routes/sponsorships.js';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api', sponsorshipRoutes);
  return app;
}

const basePayload = {
  projectName: 'Based Builders Collective',
  tokenAddress: '0x000000000000000000000000000000000000bA5e',
  chain: 'Base',
  website: 'https://builders.example',
  twitter: 'https://x.com/basedbuilders',
  telegramOrDiscord: 'https://discord.gg/builders',
  teamContact: 'ops@builders.example',
  requestType: 'partner-collab',
  budgetOrAllocation: 'Transparent 500 USDC budget; no token shill requirement.',
  lpDetails: 'LP locked, multisig treasury, public wallet disclosures.',
  whyFit: 'Builder-first Base tooling collab with public docs and demos.',
  disclaimerAccepted: true,
};

describe('sponsorship intake review states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.sponsorshipSubmission.findMany.mockResolvedValue([]);
    prismaMock.sponsorshipSubmission.create.mockImplementation(async ({ data }) => ({
      id: 'submission-1',
      submitted_at: new Date('2026-05-15T00:00:00.000Z'),
      ...data,
    }));
  });

  it('stores low-risk submissions as screening instead of auto-approval', async () => {
    const res = await supertest(buildApp()).post('/api/sponsorships').send(basePayload);

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('accepted');
    expect(res.body.reviewState).toBe('screening');
    expect(res.body.screening.recommendedStatus).toBe('screening');
    expect(prismaMock.sponsorshipSubmission.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'screening' }),
      }),
    );
  });

  it('rejects high-risk submissions instead of accepting paid hype', async () => {
    const res = await supertest(buildApp())
      .post('/api/sponsorships')
      .send({
        ...basePayload,
        tokenAddress: '',
        lpDetails: '',
        budgetOrAllocation: 'Guaranteed returns, instant profit, claim now, send funds first.',
        whyFit: 'We need users to connect wallet and enter seed phrase for airdrop now.',
      });

    expect(res.status).toBe(201);
    expect(res.body.reviewState).toBe('rejected');
    expect(res.body.screening.riskLevel).toBe('high');
    expect(res.body.message).toMatch(/not endorsement/i);
    expect(prismaMock.sponsorshipSubmission.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'rejected' }),
      }),
    );
  });

  it('exposes public review state labels on GET', async () => {
    prismaMock.sponsorshipSubmission.findMany.mockResolvedValue([
      {
        id: 'sub-approved',
        project_name: 'Approved Builder',
        token_address: basePayload.tokenAddress,
        chain: 'Base',
        website: basePayload.website,
        twitter: basePayload.twitter,
        telegram_or_discord: basePayload.telegramOrDiscord,
        team_contact: basePayload.teamContact,
        request_type: basePayload.requestType,
        budget_or_allocation: basePayload.budgetOrAllocation,
        lp_details: basePayload.lpDetails,
        why_fit: basePayload.whyFit,
        disclaimer_accepted: true,
        screening_risk_level: 'low',
        screening_flags: [],
        screening_summary: 'Manual review cleared. Still not endorsement.',
        screening_recommended_status: 'screening',
        status: 'approved',
        submitted_at: new Date('2026-05-15T00:00:00.000Z'),
      },
    ]);

    const res = await supertest(buildApp()).get('/api/sponsorships');

    expect(res.status).toBe(200);
    expect(res.body.data[0].reviewState).toBe('approved');
    expect(res.body.data[0].screening.summary).toMatch(/not endorsement/i);
  });
});
