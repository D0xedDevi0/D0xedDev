/**
 * Learn Routes — /api/learn/*
 *
 * Provides quest metadata, tools directory, and x402-gated learning stats
 * for the D0xedDev Base L2 Developer Skills Hub.
 *
 * GET /api/learn/quests        — Free — quest metadata list
 * GET /api/learn/quests/:slug  — Free — full quest with steps
 * GET /api/learn/tools         — Free — tools directory
 * GET /api/learn/stats         — x402-gated (0.01 USDC) — platform learning stats
 */

import { Router } from 'express';
import { x402PaymentMiddleware } from '../middleware/x402-payment.js';
import { PRICE_0_01_USDC } from '../lib/utils.js';

const router = Router();

// ─── Quest data (inline — mirrors lib/quest-registry.ts) ──────────────────
// NOTE: This is a server-side copy so the backend has no TS dependency.

const QUESTS = [
  {
    id: 'first-agent-base',
    title: 'Your First Agent on Base',
    slug: 'first-agent-base',
    difficulty: 'beginner',
    estimatedMinutes: 30,
    description: 'Register an agent via the API, understand x402 micropayments, and make your first paid call on Base L2.',
    icon: '🤖',
    tags: ['agent', 'x402', 'base-l2', 'beginner'],
    prerequisites: [],
    reward: 'Understand agent registration, x402 micropayments, and Base L2 basics',
    stepCount: 3,
  },
  {
    id: 'scam-detection-agent',
    title: 'Build a Scam Detection Agent',
    slug: 'scam-detection-agent',
    difficulty: 'intermediate',
    estimatedMinutes: 60,
    description: 'Use the D0xedDev ML pipeline to train a scam-detection model, deploy it, and wire it up as an agent skill.',
    icon: '🔍',
    tags: ['ml', 'scam-detection', 'python', 'agent-skill'],
    prerequisites: ['first-agent-base'],
    reward: 'Ability to build and deploy ML-powered agent skills',
    stepCount: 3,
  },
  {
    id: 'token-flywheel-mastery',
    title: 'Token Launch & Flywheel Mastery',
    slug: 'token-flywheel-mastery',
    difficulty: 'advanced',
    estimatedMinutes: 90,
    description: 'Understand DEVIO.sol, DevioFlywheel.sol, staking, and governance contracts for a full token-economics deep dive.',
    icon: '🚀',
    tags: ['solidity', 'erc20', 'governance', 'defi', 'flywheel'],
    prerequisites: ['first-agent-base'],
    reward: 'Deep understanding of DeFi token mechanics and governance on Base',
    stepCount: 3,
  },
  {
    id: 'x402-payment-deep-dive',
    title: 'x402 Payment Protocol Deep Dive',
    slug: 'x402-payment-deep-dive',
    difficulty: 'intermediate',
    estimatedMinutes: 45,
    description: 'Understand USDC micropayments on Base, facilitator setup, and how to build payment-gated endpoints with the x402 protocol.',
    icon: '💳',
    tags: ['x402', 'usdc', 'payments', 'express', 'base-l2'],
    prerequisites: ['first-agent-base'],
    reward: 'Ability to build and monetize any HTTP endpoint with x402 payments',
    stepCount: 3,
  },
  {
    id: 'multi-agent-collaboration',
    title: 'Multi-Agent Collaboration',
    slug: 'multi-agent-collaboration',
    difficulty: 'advanced',
    estimatedMinutes: 90,
    description: "Build agents that hand off tasks, use the OpenClaw protocol, and earn revenue collaboratively.",
    icon: '🕸️',
    tags: ['multi-agent', 'openclaw', 'task-handoff', 'advanced'],
    prerequisites: ['first-agent-base', 'x402-payment-deep-dive'],
    reward: 'Build production-ready multi-agent pipelines with revenue sharing',
    stepCount: 3,
  },
  {
    id: 'smart-contract-security',
    title: 'Smart Contract Security on Base',
    slug: 'smart-contract-security',
    difficulty: 'advanced',
    estimatedMinutes: 120,
    description: 'Inspired by The Ethernaut — interactive challenges around common Solidity vulnerabilities on Base L2.',
    icon: '🛡️',
    tags: ['security', 'solidity', 'reentrancy', 'audit', 'ethernaut'],
    prerequisites: ['token-flywheel-mastery'],
    reward: 'Ability to audit Solidity contracts and prevent common attack vectors',
    stepCount: 3,
  },
];

// ─── Tools data (abridged — full list in lib/tools-directory.ts) ──────────

const TOOLS_CATEGORIES = ['framework', 'testing', 'wallet', 'api-sdk', 'monitoring', 'ai-ml', 'security'];

// ─── Routes ───────────────────────────────────────────────────────────────

/**
 * GET /api/learn/quests
 * Free — returns all quest metadata (no steps)
 */
router.get('/learn/quests', (_req, res) => {
  res.json({
    status: 'success',
    data: QUESTS,
    meta: {
      total: QUESTS.length,
      byDifficulty: {
        beginner: QUESTS.filter(q => q.difficulty === 'beginner').length,
        intermediate: QUESTS.filter(q => q.difficulty === 'intermediate').length,
        advanced: QUESTS.filter(q => q.difficulty === 'advanced').length,
      },
    },
  });
});

/**
 * GET /api/learn/quests/:slug
 * Free — returns quest metadata by slug (steps come from the frontend lib)
 */
router.get('/learn/quests/:slug', (req, res) => {
  const quest = QUESTS.find(q => q.slug === req.params.slug);
  if (!quest) {
    return res.status(404).json({ status: 'error', message: 'Quest not found' });
  }
  res.json({ status: 'success', data: quest });
});

/**
 * GET /api/learn/tools
 * Free — returns tools directory categories
 */
router.get('/learn/tools', (_req, res) => {
  res.json({
    status: 'success',
    data: {
      categories: TOOLS_CATEGORIES,
      totalTools: 23,
      note: 'Full tools directory available in the frontend at /learn/tools',
    },
  });
});

/**
 * GET /api/learn/stats
 * x402-gated (0.01 USDC) — returns platform learning stats
 */
router.get('/learn/stats', x402PaymentMiddleware(PRICE_0_01_USDC), (_req, res) => {
  res.json({
    status: 'success',
    data: {
      totalQuests: QUESTS.length,
      totalTools: 23,
      questsByDifficulty: {
        beginner: QUESTS.filter(q => q.difficulty === 'beginner').length,
        intermediate: QUESTS.filter(q => q.difficulty === 'intermediate').length,
        advanced: QUESTS.filter(q => q.difficulty === 'advanced').length,
      },
      badgeContract: 'EthSkillsBadge (ERC-721) — deploy address TBD',
      featuredQuest: QUESTS[0],
    },
  });
});

export default router;
