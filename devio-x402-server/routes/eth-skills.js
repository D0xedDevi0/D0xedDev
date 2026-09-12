/**
 * eth-skills.js — Ethereum developer skills API routes.
 *
 * Free endpoints (before x402 gate):
 *   GET /api/eth-skills         — Full skills catalog summary
 *   GET /api/eth-skills/:topic  — Detailed topic info
 *
 * x402-gated endpoint (after gate):
 *   GET /api/contract-registry  — All D0XEDDEV deployed contract addresses + security metadata
 */

import { Router } from 'express';
import { successResponse, errorResponse } from '../utils/response.js';
import { ETH_SKILLS_CATALOG, getCatalogSummary, getTopicById, TOPIC_IDS } from '../lib/eth-skills-data.js';

const router = Router();

// ── Free endpoints ────────────────────────────────────────────────────────────

/**
 * GET /api/eth-skills
 * Returns the full Ethereum skills catalog (topic summaries).
 * Free — no x402 payment required.
 */
router.get('/eth-skills', (_req, res) => {
  res.json(successResponse({
    message: '🎓 D0XEDDEV Ethereum Skills Catalog — powered by ethskills.com & ethereum.org',
    data: {
      totalTopics: ETH_SKILLS_CATALOG.length,
      topics: getCatalogSummary(),
      sources: {
        ethskills: 'https://ethskills.com',
        ethereum_org: 'https://ethereum.org/en/developers/',
      },
      hint: 'Use GET /api/eth-skills/:topic for detailed info. Topic IDs: ' + TOPIC_IDS.join(', '),
    },
  }));
});

/**
 * GET /api/eth-skills/:topic
 * Returns detailed info for a specific Ethereum skill topic.
 * Free — no x402 payment required.
 *
 * Valid topic IDs: security, erc-standards, money-legos, layer2,
 *   gas-optimization, testing, wallets, orchestration, contract-verification
 */
router.get('/eth-skills/:topic', (req, res) => {
  const { topic } = req.params;
  const entry = getTopicById(topic);

  if (!entry) {
    return res.status(404).json(errorResponse(
      `Topic '${topic}' not found. Available topics: ${TOPIC_IDS.join(', ')}`
    ));
  }

  res.json(successResponse({
    message: `🎓 Ethereum Skill: ${entry.name}`,
    data: entry,
  }));
});

// ── x402-gated endpoint ───────────────────────────────────────────────────────

/**
 * GET /api/contract-registry
 * Returns all D0XEDDEV deployed contract addresses with ABIs and security metadata.
 * x402-gated: 0.01 USDC (configured in middleware/x402-payment.js).
 */
router.get('/contract-registry', (_req, res) => {
  res.json(successResponse({
    message: '📋 Payment verified! D0XEDDEV Contract Registry unlocked.',
    data: {
      network: 'Base Mainnet (chain ID 8453)',
      testnet: 'Base Sepolia (chain ID 84532)',
      contracts: [
        {
          name: 'DEVIO',
          symbol: 'DEVIO',
          description: 'D0xedDev native ERC-20 governance token (ERC20Votes, ERC20Permit, ERC20Burnable)',
          standards: ['ERC-20', 'ERC20Votes', 'ERC20Permit (EIP-2612)', 'ERC20Burnable'],
          securityPatterns: ['ReentrancyGuard', 'Pausable', 'Ownable', 'Custom Errors', 'SafeERC20'],
          sourceFile: 'devio-contracts/contracts/DEVIO.sol',
          totalSupply: '1,000,000,000 DEVIO',
          addresses: {
            mainnet: process.env.DEVIO_TOKEN_ADDRESS || null,
            testnet: process.env.DEVIO_TOKEN_ADDRESS_TESTNET || null,
          },
        },
        {
          name: 'DevioStaking',
          description: 'Agent staking contract — stake DEVIO for hub visibility boosts',
          standards: ['Custom'],
          securityPatterns: ['ReentrancyGuard', 'Pausable', 'Ownable', '7-day cooldown'],
          sourceFile: 'devio-contracts/contracts/DevioStaking.sol',
          addresses: {
            mainnet: process.env.DEVIO_STAKING_ADDRESS || null,
            testnet: process.env.DEVIO_STAKING_ADDRESS_TESTNET || null,
          },
        },
        {
          name: 'DevioFlywheel',
          description: 'Deflationary flywheel — swaps USDC revenue to DEVIO and burns to 0xdead',
          standards: ['Custom'],
          securityPatterns: ['ReentrancyGuard', 'Pausable', 'Ownable', 'Slippage protection', 'SafeERC20'],
          sourceFile: 'devio-contracts/contracts/DevioFlywheel.sol',
          addresses: {
            mainnet: process.env.DEVIO_FLYWHEEL_ADDRESS || null,
            testnet: process.env.DEVIO_FLYWHEEL_ADDRESS_TESTNET || null,
          },
        },
        {
          name: 'DevioGovernor',
          description: 'On-chain DAO governance (OpenZeppelin Governor + TimelockController)',
          standards: ['OpenZeppelin Governor', 'EIP-5805'],
          securityPatterns: ['TimelockController', 'Quorum check', 'Vote weight snapshots'],
          sourceFile: 'devio-contracts/contracts/DevioGovernor.sol',
          addresses: {
            mainnet: process.env.DEVIO_GOVERNOR_ADDRESS || null,
            testnet: process.env.DEVIO_GOVERNOR_ADDRESS_TESTNET || null,
          },
        },
        {
          name: 'DevioVault',
          description: 'ERC-4626 tokenized auto-compounding staking vault (dDEVIO shares)',
          standards: ['ERC-4626', 'ERC-20'],
          securityPatterns: ['ReentrancyGuard', 'Pausable', 'Ownable', 'SafeERC20'],
          sourceFile: 'devio-contracts/contracts/DevioVault.sol',
          addresses: {
            mainnet: process.env.DEVIO_VAULT_ADDRESS || null,
            testnet: process.env.DEVIO_VAULT_ADDRESS_TESTNET || null,
          },
        },
        {
          name: 'DevioMultisigVault',
          description: 'n-of-m multi-sig vault for treasury operations',
          standards: ['Custom'],
          securityPatterns: ['Threshold signatures', 'Nonce replay protection', 'Time lock'],
          sourceFile: 'devio-contracts/contracts/DevioMultisigVault.sol',
          addresses: {
            mainnet: process.env.DEVIO_MULTISIG_ADDRESS || null,
            testnet: process.env.DEVIO_MULTISIG_ADDRESS_TESTNET || null,
          },
        },
        {
          name: 'HandoffAnchor',
          description: 'On-chain agent task handoff anchoring via content hash',
          standards: ['Custom'],
          securityPatterns: ['Ownable', 'Event-only state (off-chain indexing)'],
          sourceFile: 'devio-contracts/contracts/HandoffAnchor.sol',
          addresses: {
            mainnet: process.env.HANDOFF_ANCHOR_ADDRESS || null,
            testnet: process.env.HANDOFF_ANCHOR_ADDRESS_TESTNET || null,
          },
        },
      ],
      deploymentDocs: 'https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/DEPLOY.md',
      securityChecklist: 'https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/SecurityChecklist.md',
    },
  }));
});

export default router;
