import { Router } from 'express';

const router = Router();

// GET /api/showcase — Free endpoint returning community showcase projects.
// Registered before the x402 payment gate so no payment is required.
// Phase 20.1 will replace hardcoded data with a dynamic Prisma model.
router.get('/showcase', (_req, res) => {
  const showcase = [
    {
      id: '1',
      name: 'ScamGuard Agent',
      description:
        'Automated token scam detection agent that screens new Base L2 tokens and posts alerts to Farcaster.',
      creator_wallet: '0x1234...5678',
      capabilities: ['scam-analysis', 'social-amplification'],
      revenue_usdc: 12.50,
      github_url: 'https://github.com/example/scamguard-agent',
      live_url: null,
      created_at: '2026-02-15T00:00:00Z',
    },
    {
      id: '2',
      name: 'TradeBot Pro',
      description:
        'AI-powered trading signals agent using D0xedDev ML pipeline with custom Aerodrome strategies.',
      creator_wallet: '0xabcd...ef01',
      capabilities: ['trading', 'token-screening'],
      revenue_usdc: 45.00,
      github_url: 'https://github.com/example/tradebot-pro',
      live_url: 'https://tradebot.example.com',
      created_at: '2026-03-01T00:00:00Z',
    },
    {
      id: '3',
      name: 'D0xedDev Japan',
      description:
        'Japanese-localized fork of D0xedDev Agent Hub with custom persona and Moltbook integration.',
      creator_wallet: '0x9876...5432',
      capabilities: ['social-amplification', 'analysis'],
      revenue_usdc: 8.75,
      github_url: 'https://github.com/example/d0xeddev-japan',
      live_url: 'https://d0xeddev.jp',
      created_at: '2026-03-05T00:00:00Z',
    },
  ];

  res.json({
    projects: showcase,
    total: showcase.length,
    message: 'Community showcase — submit your fork via GitHub Issues!',
  });
});

export default router;
