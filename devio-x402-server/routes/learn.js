/**
 * Learn Routes — /api/learn/*
 *
 * Provides quest metadata, tools directory, and x402-gated learning stats
 * for the D0xedDev Base L2 Developer Skills Hub.
 *
 * GET /api/learn/quests        — Free — quest metadata list
 * GET /api/learn/quests/:slug  — Free — full quest with steps
 * GET /api/learn/tools         — Free — tools directory
 * GET /api/learn/stats         — x402-gated (0.01 USDC via global middleware) — platform learning stats
 */

import { Router } from 'express';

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
    longDescription: 'In this quest you will spin up a minimal agent, register it with the D0xedDev Hub, fund a Base wallet with a few cents of USDC, and call a payment-gated endpoint using the x402-fetch library.',
    icon: '🤖',
    tags: ['agent', 'x402', 'base-l2', 'beginner'],
    prerequisites: [],
    reward: 'Understand agent registration, x402 micropayments, and Base L2 basics',
    steps: [
      { id: 'step-1', title: 'Set up your Base wallet', content: 'Install MetaMask or Coinbase Wallet, add Base Mainnet (Chain ID 8453), and fund with USDC.', language: 'typescript', checkpoint: 'Wallet connected to Base Mainnet' },
      { id: 'step-2', title: 'Register your agent', content: 'Call POST /api/agents with signed metadata.', language: 'typescript', checkpoint: 'Agent registered with an ID' },
      { id: 'step-3', title: 'Make your first x402-gated call', content: 'Use x402-fetch to call a payment-gated endpoint.', language: 'typescript', checkpoint: '0.01 USDC payment confirmed' },
    ],
  },
  {
    id: 'scam-detection-agent',
    title: 'Build a Scam Detection Agent',
    slug: 'scam-detection-agent',
    difficulty: 'intermediate',
    estimatedMinutes: 60,
    description: 'Use the D0xedDev ML pipeline to train a scam-detection model, deploy it, and wire it up as an agent skill.',
    longDescription: 'You will explore the ML scam-detection pipeline (scikit-learn / LightGBM), train the model, deploy the endpoint, then expose it as a priced agent skill through the x402 server.',
    icon: '🔍',
    tags: ['ml', 'scam-detection', 'python', 'agent-skill'],
    prerequisites: ['first-agent-base'],
    reward: 'Ability to build and deploy ML-powered agent skills',
    steps: [
      { id: 'step-1', title: 'Understand the feature pipeline', content: 'Review ml/features/ to understand on-chain feature extraction.', language: 'python', checkpoint: 'Can extract features for a known token address' },
      { id: 'step-2', title: 'Train a LightGBM model', content: 'Run python -m ml.models.lightgbm_trainer to create lgbm_model.joblib.', language: 'bash', checkpoint: 'lgbm_model.joblib created in ml/' },
      { id: 'step-3', title: 'Call the scam-score endpoint', content: 'Test POST /api/scam-score (0.01 USDC) with known tokens.', language: 'typescript', checkpoint: 'scam_score between 0 and 1 received' },
    ],
  },
  {
    id: 'token-flywheel-mastery',
    title: 'Token Launch & Flywheel Mastery',
    slug: 'token-flywheel-mastery',
    difficulty: 'advanced',
    estimatedMinutes: 90,
    description: 'Understand DEVIO.sol, DevioFlywheel.sol, staking, and governance contracts for a full token-economics deep dive.',
    longDescription: 'This advanced quest walks through the full DEVIO token ecosystem: ERC-20 mechanics, staking flywheel, revenue distribution, governance with time-locks, and the upgrade path.',
    icon: '🚀',
    tags: ['solidity', 'erc20', 'governance', 'defi', 'flywheel'],
    prerequisites: ['first-agent-base'],
    reward: 'Deep understanding of DeFi token mechanics and governance on Base',
    steps: [
      { id: 'step-1', title: 'Compile and test the contracts', content: 'Run npx hardhat compile && npx hardhat test from devio-contracts/.', language: 'bash', checkpoint: 'All Hardhat tests pass' },
      { id: 'step-2', title: 'Explore the flywheel mechanics', content: 'Read contracts/DevioFlywheel.sol and understand rewardPerToken accounting.', language: 'solidity', checkpoint: 'Can explain the reward-per-token pattern' },
      { id: 'step-3', title: 'Propose and pass a governance vote', content: 'Use DevioGovernor to propose, vote, and execute a parameter change.', language: 'typescript', checkpoint: 'Governance proposal executed on-chain' },
    ],
  },
  {
    id: 'x402-payment-deep-dive',
    title: 'x402 Payment Protocol Deep Dive',
    slug: 'x402-payment-deep-dive',
    difficulty: 'intermediate',
    estimatedMinutes: 45,
    description: 'Understand USDC micropayments on Base, facilitator setup, and how to build payment-gated endpoints with the x402 protocol.',
    longDescription: 'The x402 protocol extends HTTP with a 402 Payment Required flow. This quest walks through the entire flow from scratch.',
    icon: '💳',
    tags: ['x402', 'usdc', 'payments', 'express', 'base-l2'],
    prerequisites: ['first-agent-base'],
    reward: 'Ability to build and monetize any HTTP endpoint with x402 payments',
    steps: [
      { id: 'step-1', title: 'Understand the 402 handshake', content: 'A 402 response tells the client how much to pay and to which address.', language: 'json', checkpoint: 'Can describe the 402 handshake' },
      { id: 'step-2', title: 'Add x402 middleware to an Express route', content: 'Wrap an Express route with paymentMiddleware to instantly monetize it.', language: 'javascript', checkpoint: 'Endpoint returns 402 without payment' },
      { id: 'step-3', title: 'Verify payments on-chain', content: 'Use ethers.js to verify USDC transfers on Base before serving the response.', language: 'typescript', checkpoint: 'USDC transfer verified on Base' },
    ],
  },
  {
    id: 'multi-agent-collaboration',
    title: 'Multi-Agent Collaboration',
    slug: 'multi-agent-collaboration',
    difficulty: 'advanced',
    estimatedMinutes: 90,
    description: "Build agents that hand off tasks, use the OpenClaw protocol, and earn revenue collaboratively.",
    longDescription: "Advanced agents don't work alone — they delegate. This quest builds two agents that collaborate via the OpenClaw protocol.",
    icon: '🕸️',
    tags: ['multi-agent', 'openclaw', 'task-handoff', 'advanced'],
    prerequisites: ['first-agent-base', 'x402-payment-deep-dive'],
    reward: 'Build production-ready multi-agent pipelines with revenue sharing',
    steps: [
      { id: 'step-1', title: 'Understand the task hand-off schema', content: 'Review the task schema in devio-x402-server/prisma/schema.prisma.', language: 'typescript', checkpoint: 'Task hand-off reflected in the hub dashboard' },
      { id: 'step-2', title: 'Register coordinator and specialist agents', content: 'Register two agents with complementary capabilities.', language: 'typescript', checkpoint: 'Both agents visible in /agents directory' },
      { id: 'step-3', title: 'Implement an OpenClaw webhook', content: 'Handle task assignments and post results back to the hub.', language: 'javascript', checkpoint: 'Webhook receives tasks and posts results back' },
    ],
  },
  {
    id: 'smart-contract-security',
    title: 'Smart Contract Security on Base',
    slug: 'smart-contract-security',
    difficulty: 'advanced',
    estimatedMinutes: 120,
    description: 'Inspired by The Ethernaut — interactive challenges around common Solidity vulnerabilities on Base L2.',
    longDescription: 'Security is the most critical skill for any Solidity developer. This quest covers reentrancy, integer overflow, access control, oracle manipulation, and more.',
    icon: '🛡️',
    tags: ['security', 'solidity', 'reentrancy', 'audit', 'ethernaut'],
    prerequisites: ['token-flywheel-mastery'],
    reward: 'Ability to audit Solidity contracts and prevent common attack vectors',
    steps: [
      { id: 'step-1', title: 'Reentrancy — exploit and fix', content: 'Exploit the vulnerable bank contract, then apply checks-effects-interactions to fix it.', language: 'solidity', checkpoint: 'Reentrancy attack PoC confirmed' },
      { id: 'step-2', title: 'Integer overflow (pre-Solidity 0.8)', content: 'Understand SafeMath and why Solidity 0.8+ is safer.', language: 'solidity', checkpoint: 'Overflow wrapping demonstrated' },
      { id: 'step-3', title: 'Access control — tx.origin vs msg.sender', content: 'Always use msg.sender instead of tx.origin for authentication.', language: 'solidity', checkpoint: 'Phishing exploit confirmed on local Hardhat network' },
    ],
  },
];

// ─── Tools data (inline — mirrors lib/tools-directory.ts) ─────────────────
// NOTE: Server-side copy so the backend has no TS dependency.

const TOOLS = [
  { id: 'hardhat', name: 'Hardhat', category: 'framework', description: 'Ethereum development environment for professionals.', url: 'https://hardhat.org', icon: '⛏️', baseL2Compatible: true },
  { id: 'foundry', name: 'Foundry', category: 'framework', description: 'Blazing-fast smart contract toolkit written in Rust.', url: 'https://book.getfoundry.sh', icon: '🔨', baseL2Compatible: true },
  { id: 'scaffold-eth', name: 'Scaffold-ETH 2', category: 'framework', description: 'Full-stack dApp development framework with Next.js.', url: 'https://scaffoldeth.io', icon: '🏗️', baseL2Compatible: true },
  { id: 'ethers-v6', name: 'ethers.js v6', category: 'api-sdk', description: 'Complete Ethereum wallet implementation and utilities library.', url: 'https://docs.ethers.org/v6', icon: '📦', baseL2Compatible: true },
  { id: 'viem', name: 'viem', category: 'api-sdk', description: 'TypeScript interface for Ethereum with a focus on developer experience.', url: 'https://viem.sh', icon: '🔵', baseL2Compatible: true },
  { id: 'wagmi', name: 'wagmi', category: 'api-sdk', description: 'React hooks for Ethereum — built on viem.', url: 'https://wagmi.sh', icon: '🪝', baseL2Compatible: true },
  { id: 'alchemy-sdk', name: 'Alchemy SDK', category: 'api-sdk', description: 'Enhanced provider with NFT API, token API, and webhooks.', url: 'https://docs.alchemy.com/reference/sdk-get-started', icon: '⚗️', baseL2Compatible: true },
  { id: 'coinbase-cdp', name: 'Coinbase CDP', category: 'wallet', description: 'Coinbase Developer Platform SDK for Base — server wallets, payments.', url: 'https://docs.cdp.coinbase.com', icon: '🟦', baseL2Compatible: true },
  { id: 'metamask-sdk', name: 'MetaMask SDK', category: 'wallet', description: 'Connect MetaMask to any dApp across platforms.', url: 'https://docs.metamask.io/sdk', icon: '🦊', baseL2Compatible: true },
  { id: 'slither', name: 'Slither', category: 'security', description: 'Static analysis framework for Solidity smart contracts.', url: 'https://github.com/crytic/slither', icon: '🐍', baseL2Compatible: true },
  { id: 'mythril', name: 'Mythril', category: 'security', description: 'Security analysis tool for EVM bytecode.', url: 'https://github.com/Consensys/mythril', icon: '🔮', baseL2Compatible: true },
  { id: 'openzeppelin', name: 'OpenZeppelin Contracts', category: 'security', description: 'Audited, reusable smart contracts including ERC-20/721/1155.', url: 'https://openzeppelin.com/contracts', icon: '🛡️', baseL2Compatible: true },
  { id: 'tenderly', name: 'Tenderly', category: 'monitoring', description: 'Smart contract monitoring, debugging, and simulation platform.', url: 'https://tenderly.co', icon: '📡', baseL2Compatible: true },
  { id: 'hardhat-deploy', name: 'hardhat-deploy', category: 'framework', description: 'Hardhat plugin for named deployments and multi-network management.', url: 'https://github.com/wighawag/hardhat-deploy', icon: '🚀', baseL2Compatible: true },
  { id: 'remix', name: 'Remix IDE', category: 'framework', description: 'Browser-based Solidity IDE for rapid prototyping and learning.', url: 'https://remix.ethereum.org', icon: '🎛️', baseL2Compatible: true },
  { id: 'mocha', name: 'Mocha + Chai', category: 'testing', description: 'Classic JS test runner and assertion library used with Hardhat.', url: 'https://mochajs.org', icon: '☕', baseL2Compatible: true },
  { id: 'vitest', name: 'Vitest', category: 'testing', description: 'Vite-native test framework — used for x402 server tests in this repo.', url: 'https://vitest.dev', icon: '⚡', baseL2Compatible: false },
  { id: 'forge-test', name: 'Forge Tests', category: 'testing', description: 'Foundry\'s built-in test runner — write tests in Solidity.', url: 'https://book.getfoundry.sh/forge/tests', icon: '🔥', baseL2Compatible: true },
  { id: 'lightgbm', name: 'LightGBM', category: 'ai-ml', description: 'Gradient boosting framework used for ML scam detection in this repo.', url: 'https://lightgbm.readthedocs.io', icon: '🚀', baseL2Compatible: false },
  { id: 'scikit-learn', name: 'scikit-learn', category: 'ai-ml', description: 'Python ML library for feature engineering and model training.', url: 'https://scikit-learn.org', icon: '🤖', baseL2Compatible: false },
  { id: 'basescan', name: 'BaseScan', category: 'monitoring', description: 'Block explorer for Base Mainnet and Base Sepolia.', url: 'https://basescan.org', icon: '🔍', baseL2Compatible: true },
  { id: 'x402-fetch', name: 'x402-fetch', category: 'api-sdk', description: 'Drop-in fetch wrapper that handles 402 payment flows automatically.', url: 'https://github.com/coinbase/x402', icon: '💳', baseL2Compatible: true },
  { id: 'prisma', name: 'Prisma ORM', category: 'api-sdk', description: 'Type-safe database client used for agent and task persistence.', url: 'https://www.prisma.io', icon: '🔷', baseL2Compatible: false },
  { id: 'sentry', name: 'Sentry', category: 'monitoring', description: 'Error tracking and performance monitoring — integrated in this repo.', url: 'https://sentry.io', icon: '🪲', baseL2Compatible: false },
];

// ─── Routes ───────────────────────────────────────────────────────────────

/**
 * GET /api/learn/quests
 * Free — returns all quest metadata (no steps)
 */
router.get('/learn/quests', (_req, res) => {
  res.json({
    status: 'success',
    data: QUESTS.map(({ steps: _steps, ...meta }) => meta),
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
 * Free — returns full quest including steps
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
 * Free — returns full tools directory
 */
router.get('/learn/tools', (_req, res) => {
  const categories = [...new Set(TOOLS.map(t => t.category))];
  res.json({
    status: 'success',
    data: {
      tools: TOOLS,
      categories,
      totalTools: TOOLS.length,
      byCategory: Object.fromEntries(
        categories.map(cat => [cat, TOOLS.filter(t => t.category === cat).length])
      ),
    },
  });
});

/**
 * GET /api/learn/stats
 * x402-gated (0.01 USDC) via the global x402PaymentMiddleware — returns platform learning stats
 */
router.get('/learn/stats', (_req, res) => {
  res.json({
    status: 'success',
    data: {
      totalQuests: QUESTS.length,
      totalTools: TOOLS.length,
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
