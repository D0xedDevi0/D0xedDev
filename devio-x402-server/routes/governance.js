/**
 * GET /api/governance/stats   — aggregate DAO & staking stats
 * GET /api/staking/stats      — alias used by the staking UI
 *
 * Free (no x402 gate) endpoints. Returns live on-chain data when contracts
 * are deployed; returns a stub when env vars are absent.
 */

import { Router } from 'express';
import { JsonRpcProvider, Contract, formatEther } from 'ethers';
import { checkRateLimit } from '../middleware/rate-limit.js';

const router = Router();

// ── Contract addresses from env ────────────────────────────────────────────
const DEVIO_STAKING_ADDRESS = process.env.DEVIO_STAKING_ADDRESS;
const DEVIO_GOVERNOR_ADDRESS = process.env.DEVIO_GOVERNOR_ADDRESS;
const DEVIO_TOKEN_ADDRESS = process.env.DEVIO_TOKEN_ADDRESS;
const BASE_RPC_URL = process.env.BASE_RPC_URL || `https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`;

// ── Minimal ABIs ───────────────────────────────────────────────────────────
const STAKING_ABI = [
  'function totalStaked() view returns (uint256)',
  'function getStake(address) view returns (uint256 amount, uint256 stakedAt, uint256 pendingUnstake, uint256 cooldownStartedAt)',
  'function getBoostMultiplier(address) view returns (uint256)',
  'function TIER1_THRESHOLD() view returns (uint256)',
  'function TIER2_THRESHOLD() view returns (uint256)',
  'function TIER3_THRESHOLD() view returns (uint256)',
];

const GOVERNOR_ABI = [
  'function proposalCount() view returns (uint256)',
  'function votingDelay() view returns (uint256)',
  'function votingPeriod() view returns (uint256)',
  'function proposalThreshold() view returns (uint256)',
  'function quorumNumerator() view returns (uint256)',
];

const ERC20_VOTES_ABI = [
  'function totalSupply() view returns (uint256)',
  'function getVotes(address) view returns (uint256)',
];

// ── Simple in-memory cache (60 s TTL) ─────────────────────────────────────
let statsCache = null;
let statsCacheTs = 0;
const CACHE_TTL = 60_000;

// ── Stub returned when contracts are not yet deployed ─────────────────────
function stub() {
  return {
    deployed: false,
    staking: {
      totalStaked: '0',
      tier1Threshold: '1000',
      tier2Threshold: '10000',
      tier3Threshold: '100000',
    },
    governance: {
      proposalCount: 0,
      votingDelay: 1,
      votingPeriod: 50400,
      proposalThreshold: '100000',
      quorumNumerator: 4,
    },
  };
}

async function fetchGovernanceStats() {
  // Return the stub only when neither contract is deployed yet.
  // If just one address is set we still try to fetch what we can —
  // each contract block below is guarded independently.
  if (!DEVIO_STAKING_ADDRESS && !DEVIO_GOVERNOR_ADDRESS) {
    return stub();
  }

  const provider = new JsonRpcProvider(BASE_RPC_URL);
  const result = { deployed: true, staking: {}, governance: {} };

  // Staking stats
  if (DEVIO_STAKING_ADDRESS) {
    try {
      const staking = new Contract(DEVIO_STAKING_ADDRESS, STAKING_ABI, provider);
      const [totalStaked, tier1, tier2, tier3] = await Promise.all([
        staking.totalStaked(),
        staking.TIER1_THRESHOLD(),
        staking.TIER2_THRESHOLD(),
        staking.TIER3_THRESHOLD(),
      ]);
      result.staking = {
        totalStaked: formatEther(totalStaked),
        tier1Threshold: formatEther(tier1),
        tier2Threshold: formatEther(tier2),
        tier3Threshold: formatEther(tier3),
      };
    } catch (err) {
      result.staking = { error: err.message };
    }
  }

  // Governance stats
  if (DEVIO_GOVERNOR_ADDRESS) {
    try {
      const gov = new Contract(DEVIO_GOVERNOR_ADDRESS, GOVERNOR_ABI, provider);
      const [votingDelay, votingPeriod, proposalThreshold, quorumNumerator] = await Promise.all([
        gov.votingDelay(),
        gov.votingPeriod(),
        gov.proposalThreshold(),
        gov.quorumNumerator(),
      ]);
      result.governance = {
        votingDelay: Number(votingDelay),
        votingPeriod: Number(votingPeriod),
        proposalThreshold: formatEther(proposalThreshold),
        quorumNumerator: Number(quorumNumerator),
      };
    } catch (err) {
      result.governance = { error: err.message };
    }
  }

  return result;
}

// GET /api/governance/stats
router.get('/governance/stats', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60_000)) {
    return res.status(429).json({ error: 'Too many requests.' });
  }

  if (statsCache && Date.now() - statsCacheTs < CACHE_TTL) {
    return res.json(statsCache);
  }

  try {
    const data = await fetchGovernanceStats();
    statsCache = data;
    statsCacheTs = Date.now();
    res.json(data);
  } catch (err) {
    console.error('GET /api/governance/stats error:', err.message);
    res.status(500).json({ error: 'Failed to fetch governance stats.' });
  }
});

// GET /api/staking/stats — alias (same data)
router.get('/staking/stats', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60_000)) {
    return res.status(429).json({ error: 'Too many requests.' });
  }

  if (statsCache && Date.now() - statsCacheTs < CACHE_TTL) {
    return res.json(statsCache);
  }

  try {
    const data = await fetchGovernanceStats();
    statsCache = data;
    statsCacheTs = Date.now();
    res.json(data);
  } catch (err) {
    console.error('GET /api/staking/stats error:', err.message);
    res.status(500).json({ error: 'Failed to fetch staking stats.' });
  }
});

// GET /api/staking/position?wallet=0x...
// Returns the staking position (stake amount, boost multiplier) for a given wallet.
router.get('/staking/position', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60_000)) {
    return res.status(429).json({ error: 'Too many requests.' });
  }

  const { wallet } = req.query;
  if (!wallet || !/^0x[0-9a-fA-F]{40}$/.test(wallet)) {
    return res.status(400).json({ error: 'Invalid or missing wallet address.' });
  }

  if (!DEVIO_STAKING_ADDRESS) {
    return res.json({
      deployed: false,
      wallet,
      amount: '0',
      pendingUnstake: '0',
      cooldownEndsAt: null,
      boostMultiplier: '1.0',
      boostTier: 0,
    });
  }

  try {
    const provider = new JsonRpcProvider(BASE_RPC_URL);
    const staking = new Contract(DEVIO_STAKING_ADDRESS, STAKING_ABI, provider);
    const [stakeInfo, multiplierRaw] = await Promise.all([
      staking.getStake(wallet),
      staking.getBoostMultiplier(wallet),
    ]);

    const [amount, , pendingUnstake, cooldownStartedAt] = stakeInfo;
    const COOLDOWN_PERIOD = 7 * 24 * 60 * 60;
    const cooldownEndsAt = cooldownStartedAt > 0n
      ? Number(cooldownStartedAt) + COOLDOWN_PERIOD
      : null;

    // multiplierRaw is scaled by 1e18 (e.g. 1.5e18 = 1.5x)
    const multiplier = Number(formatEther(multiplierRaw)).toFixed(1);
    const boostTier =
      amount >= BigInt('100000') * BigInt(1e18) ? 3 :
      amount >= BigInt('10000') * BigInt(1e18)  ? 2 :
      amount >= BigInt('1000')  * BigInt(1e18)  ? 1 : 0;

    res.json({
      deployed: true,
      wallet,
      amount: formatEther(amount),
      pendingUnstake: formatEther(pendingUnstake),
      cooldownEndsAt,
      boostMultiplier: multiplier,
      boostTier,
    });
  } catch (err) {
    console.error('GET /api/staking/position error:', err.message);
    res.status(500).json({ error: 'Failed to fetch staking position.' });
  }
});

export default router;
