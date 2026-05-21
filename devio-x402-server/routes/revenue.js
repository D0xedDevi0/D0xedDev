import { Router } from 'express';
import { JsonRpcProvider, Contract, formatEther, formatUnits, id as ethersId, zeroPadValue } from 'ethers';
import { checkRateLimit } from '../middleware/rate-limit.js';
import { networkConfig, payTo } from '../config.js';
import { guessEndpoint } from '../lib/utils.js';
import { USDC_ADDRESS, USDC_ABI } from '../utils/constants.js';

const router = Router();

// Simple revenue data cache (avoids hammering Alchemy on each request)
let revenueCache = null;
let revenueCacheTs = 0;
const REVENUE_CACHE_TTL = 60_000; // 1 minute

// GET /api/revenue — free revenue dashboard
router.get('/revenue', async (req, res) => {
  if (!checkRateLimit(req.ip, 10, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }

  const alchemyKey = process.env.ALCHEMY_API_KEY;
  const rpcUrl = process.env.BASE_RPC_URL ||
    (alchemyKey ? `https://base-mainnet.g.alchemy.com/v2/${alchemyKey}` : null);
  if (!rpcUrl) {
    return res.status(503).json({
      status: 'error',
      message: 'BASE_RPC_URL or ALCHEMY_API_KEY not configured. Set one in .env to enable revenue tracking.',
    });
  }

  // Return cached data if fresh
  if (revenueCache && Date.now() - revenueCacheTs < REVENUE_CACHE_TTL) {
    return res.json(revenueCache);
  }

  try {
    const provider = new JsonRpcProvider(rpcUrl);
    const network = await provider.getNetwork();
    if (network.chainId !== 8453n) {
      return res.status(503).json({
        status: 'error',
        message: 'Revenue tracking requires a Base Mainnet RPC URL (chainId 8453).',
      });
    }

    // Fetch wallet balances and current block in parallel
    const usdcContract = new Contract(USDC_ADDRESS, USDC_ABI, provider);
    const [ethBalanceWei, usdcBalanceRaw, currentBlock] = await Promise.all([
      provider.getBalance(payTo),
      usdcContract.balanceOf(payTo),
      provider.getBlockNumber(),
    ]);

    // Scan last 10 000 blocks (~5.5 h on Base at 2 s/block) for USDC transfers to our wallet
    const WINDOW_BLOCKS = 10_000;
    const fromBlock = currentBlock - WINDOW_BLOCKS;
    const transferTopic = ethersId('Transfer(address,address,uint256)');
    const addressTopic = zeroPadValue(payTo.toLowerCase(), 32);

    const logs = await provider.getLogs({
      address: USDC_ADDRESS,
      topics: [transferTopic, null, addressTopic],
      fromBlock,
      toBlock: currentBlock,
    });

    const recentTransfers = logs.map((log) => {
      const amount = parseFloat(formatUnits(log.data, 6));
      return {
        amount,
        endpoint: guessEndpoint(amount),
        blockNumber: log.blockNumber,
        txHash: log.transactionHash,
      };
    });

    const totalRevenue = recentTransfers.reduce((sum, t) => sum + t.amount, 0);

    const result = {
      status: 'success',
      data: {
        timestamp: new Date().toISOString(),
        wallet: payTo,
        network: networkConfig.name,
        balance: {
          eth: formatEther(ethBalanceWei),
          usdc: formatUnits(usdcBalanceRaw, 6),
        },
        revenue: {
          windowBlocks: WINDOW_BLOCKS,
          windowHours: Math.round((WINDOW_BLOCKS * 2 / 3600) * 10) / 10,
          total: Math.round(totalRevenue * 1_000_000) / 1_000_000,
          transferCount: recentTransfers.length,
        },
        recentTransfers: recentTransfers.slice(-20).reverse(),
      },
    };

    revenueCache = result;
    revenueCacheTs = Date.now();
    res.json(result);
  } catch (err) {
    console.error('GET /api/revenue error:', err.message);
    res.status(503).json({ status: 'error', message: 'Failed to fetch revenue data from blockchain.' });
  }
});

export default router;
