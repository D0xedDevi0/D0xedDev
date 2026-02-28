/**
 * Agent Revenue Sharing — x402 Payout System
 * Phase 9.5: Agents earn 5% of every x402 payment made to their endpoint.
 *
 * Key functions:
 *   calculateAgentCommission  — compute 5% of a payment amount
 *   recordPaymentAndPayout    — persist payment record + trigger real-time payout
 *   executeAgentPayout        — transfer USDC or $DEVIO from treasury to agent wallet
 *   getAgentEarnings          — fetch earnings summary for a given agent
 *   batchProcessPayouts       — process all queued payouts (daily cron job)
 */

import { JsonRpcProvider, Wallet, Contract, parseUnits } from 'ethers';
import prisma from './prisma.js';

// ── Constants ─────────────────────────────────────────────────────────────────

const COMMISSION_RATE = 0.05; // 5% of every x402 payment
const DUST_THRESHOLD_USDC = 0.001; // Skip payouts below 0.001 USDC

const USDC_ADDRESS = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'; // Base USDC (6 dec)

// Minimal ERC-20 ABI — only transfer + balanceOf needed
const ERC20_ABI = [
  'function transfer(address to, uint256 amount) returns (bool)',
  'function balanceOf(address account) view returns (uint256)',
];

// ── Public API ─────────────────────────────────────────────────────────────────

/**
 * Calculate the agent commission (5%) for a given payment amount.
 * @param {number} paymentAmount  Payment in USDC (human-readable, e.g. 0.01)
 * @returns {number} Commission amount
 */
export function calculateAgentCommission(paymentAmount) {
  return paymentAmount * COMMISSION_RATE;
}

/**
 * Record an x402 payment and immediately pay the agent if the commission
 * exceeds the dust threshold.  Falls back to the batch queue on transfer
 * failure so no earnings are ever lost.
 *
 * @param {Object} params
 * @param {number} params.paymentAmount   Payment in USDC (e.g. 0.01)
 * @param {string} params.paymentToken    'USDC' or 'DEVIO'
 * @param {string} params.paymentHash     On-chain tx hash or x402 payment reference
 * @param {string} params.agentId         Agent UUID to receive the commission
 * @param {string} params.endpoint        API endpoint accessed (e.g. '/api/agents/:id')
 * @param {string} params.payer           Payer wallet address
 * @returns {Promise<Object>} Persisted AgentPayment record
 */
export async function recordPaymentAndPayout({ paymentAmount, paymentToken, paymentHash, agentId, endpoint, payer }) {
  const commission = calculateAgentCommission(paymentAmount);
  const shouldPayout = commission >= DUST_THRESHOLD_USDC;

  let payoutHash = null;
  let status = 'pending';

  if (shouldPayout) {
    try {
      payoutHash = await executeAgentPayout(agentId, commission, paymentToken);
      status = 'paid';
    } catch (err) {
      console.error(`❌ Immediate payout failed for agent ${agentId}:`, err.message);
      status = 'queued'; // fall back to daily batch
    }
  } else {
    status = 'dust_skipped';
    console.log(
      `⏭️  Dust threshold: skipping payout for agent ${agentId} — ` +
      `commission ${commission} USDC < threshold ${DUST_THRESHOLD_USDC} USDC`,
    );
  }

  // Persist payment record
  const payment = await prisma.agentPayment.create({
    data: {
      agent_id: agentId,
      payment_amount: paymentAmount,
      commission_amount: commission,
      token: paymentToken,
      payment_hash: paymentHash,
      payout_hash: payoutHash,
      endpoint,
      payer,
      status,
      paid_at: status === 'paid' ? new Date() : null,
    },
  });

  // Accumulate agent earnings counters
  await prisma.agent.update({
    where: { id: agentId },
    data: {
      total_earnings: { increment: commission },
      lifetime_payments: { increment: 1 },
    },
  });

  // If transfer failed, enqueue for the daily batch job
  if (status === 'queued') {
    await prisma.agentPayoutQueue.create({
      data: {
        agent_id: agentId,
        amount: commission,
        token: paymentToken,
        payment_id: payment.id,
      },
    });
  }

  console.log(`💰 Agent payment recorded: agent=${agentId} commission=${commission} ${paymentToken} status=${status}`);
  return payment;
}

/**
 * Transfer tokens from the treasury wallet to an agent's registered wallet.
 *
 * @param {string} agentId  Agent UUID
 * @param {number} amount   Human-readable amount to transfer (e.g. 0.005)
 * @param {string} token    'USDC' or 'DEVIO'
 * @returns {Promise<string>} Transaction hash
 */
export async function executeAgentPayout(agentId, amount, token) {
  const rpcUrl = process.env.BASE_RPC_URL;
  const treasuryKey = process.env.WALLET_PRIVATE_KEY;

  if (!rpcUrl || !treasuryKey) {
    throw new Error('BASE_RPC_URL or WALLET_PRIVATE_KEY not configured — cannot execute payout');
  }

  const agent = await prisma.agent.findUnique({ where: { id: agentId } });
  if (!agent) throw new Error(`Agent ${agentId} not found`);

  let tokenAddress;
  let decimals;
  if (token === 'USDC') {
    tokenAddress = USDC_ADDRESS;
    decimals = 6;
  } else if (token === 'DEVIO') {
    tokenAddress = process.env.DEVIO_TOKEN_ADDRESS;
    decimals = 18;
  } else {
    throw new Error(`Unsupported payout token: ${token}`);
  }

  if (!tokenAddress) {
    throw new Error(`Token address not configured for ${token}`);
  }

  const provider = new JsonRpcProvider(rpcUrl);
  const treasury = new Wallet(treasuryKey, provider);
  const contract = new Contract(tokenAddress, ERC20_ABI, treasury);

  const amountWei = parseUnits(String(amount), decimals);

  // Sanity-check: ensure treasury has enough balance before attempting transfer
  const balance = await contract.balanceOf(treasury.address);
  if (balance < amountWei) {
    throw new Error(
      `Insufficient treasury balance for ${token} payout: ` +
      `have ${balance}, need ${amountWei}`,
    );
  }

  const tx = await contract.transfer(agent.wallet, amountWei);
  const receipt = await tx.wait();

  console.log(`✅ Payout sent: ${amount} ${token} → ${agent.wallet} (tx: ${receipt.hash})`);
  return receipt.hash;
}

/**
 * Fetch an earnings summary for a given agent — used by the dashboard and API.
 *
 * @param {string} agentId  Agent UUID
 * @returns {Promise<Object|null>}
 */
export async function getAgentEarnings(agentId) {
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    select: {
      id: true,
      name: true,
      wallet: true,
      total_earnings: true,
      lifetime_payments: true,
    },
  });

  if (!agent) return null;

  const recentPayouts = await prisma.agentPayment.findMany({
    where: { agent_id: agentId },
    orderBy: { created_at: 'desc' },
    take: 10,
  });

  const pendingBatch = await prisma.agentPayoutQueue.aggregate({
    where: { agent_id: agentId, processed: false },
    _sum: { amount: true },
    _count: true,
  });

  const totalEarnings = Number(agent.total_earnings);
  const lifetimePayments = agent.lifetime_payments;

  return {
    agentId: agent.id,
    agentName: agent.name,
    wallet: agent.wallet,
    totalEarnings,
    lifetimePayments,
    avgCommissionPerPayment: lifetimePayments > 0 ? totalEarnings / lifetimePayments : 0,
    pendingBatchAmount: Number(pendingBatch._sum.amount ?? 0),
    pendingBatchCount: pendingBatch._count,
    recentPayouts: recentPayouts.map((p) => ({
      id: p.id,
      amount: Number(p.commission_amount),
      token: p.token,
      endpoint: p.endpoint,
      status: p.status,
      payoutHash: p.payout_hash,
      createdAt: p.created_at,
    })),
  };
}

/**
 * Process all unprocessed entries in the payout queue.
 * Intended to be called from the daily cron job at 2 AM.
 *
 * @returns {Promise<{processed: number, failed: number, total: number}>}
 */
export async function batchProcessPayouts() {
  const queue = await prisma.agentPayoutQueue.findMany({
    where: { processed: false },
    include: { agent: true },
    orderBy: { created_at: 'asc' },
  });

  if (queue.length === 0) {
    console.log('📭 Batch payout: queue is empty, nothing to process.');
    return { processed: 0, failed: 0, total: 0 };
  }

  console.log(`🔄 Batch payout: processing ${queue.length} queued items…`);

  let processed = 0;
  let failed = 0;

  for (const item of queue) {
    try {
      const txHash = await executeAgentPayout(item.agent_id, Number(item.amount), item.token);

      await prisma.agentPayoutQueue.update({
        where: { id: item.id },
        data: { processed: true, processed_at: new Date() },
      });

      await prisma.agentPayment.update({
        where: { id: item.payment_id },
        data: { payout_hash: txHash, status: 'paid', paid_at: new Date() },
      });

      processed++;
      console.log(`  ✅ ${item.amount} ${item.token} → agent ${item.agent_id} (tx: ${txHash})`);
    } catch (err) {
      failed++;
      console.error(`  ❌ Queue item ${item.id} failed:`, err.message);
    }
  }

  console.log(`✅ Batch complete: ${processed} processed, ${failed} failed out of ${queue.length} total`);
  return { processed, failed, total: queue.length };
}
