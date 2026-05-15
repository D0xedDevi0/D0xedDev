import assert from 'node:assert/strict';

const createCalls = [];
let findManyRows = [];
const prismaMock = {
  sponsorshipSubmission: {
    async findMany() {
      return findManyRows;
    },
    async create({ data }) {
      createCalls.push(data);
      return {
        id: 'submission-1',
        submitted_at: new Date('2026-05-15T00:00:00.000Z'),
        ...data,
      };
    },
  },
};

globalThis.__DEVIO_SPONSORSHIP_PRISMA_MOCK__ = prismaMock;

const express = (await import('express')).default;
const request = (await import('supertest')).default;
const { default: sponsorshipRoutes } = await import('../routes/sponsorships.js');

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

async function run() {
  const lowRisk = await request(buildApp()).post('/api/sponsorships').send(basePayload);
  assert.equal(lowRisk.status, 201);
  assert.equal(lowRisk.body.status, 'accepted');
  assert.equal(lowRisk.body.reviewState, 'screening');
  assert.equal(lowRisk.body.screening.recommendedStatus, 'screening');
  assert.equal(createCalls.at(-1).status, 'screening');

  const highRisk = await request(buildApp())
    .post('/api/sponsorships')
    .send({
      ...basePayload,
      tokenAddress: '',
      lpDetails: '',
      budgetOrAllocation: 'Guaranteed returns, instant profit, claim now, send funds first.',
      whyFit: 'We need users to connect wallet and enter seed phrase for airdrop now.',
    });
  assert.equal(highRisk.status, 201);
  assert.equal(highRisk.body.reviewState, 'rejected');
  assert.equal(highRisk.body.screening.riskLevel, 'high');
  assert.match(highRisk.body.message, /not endorsement/i);
  assert.equal(createCalls.at(-1).status, 'rejected');

  findManyRows = [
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
  ];

  const listed = await request(buildApp()).get('/api/sponsorships');
  assert.equal(listed.status, 200);
  assert.equal(listed.body.data[0].reviewState, 'approved');
  assert.match(listed.body.data[0].screening.summary, /not endorsement/i);

  console.log('sponsorship review state checks passed');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
