/**
 * Anchor Handoff Chain to Base L2
 * Reads task handoff chain from Postgres
 * Computes Merkle root
 * Submits tx to Base Mainnet
 */

import { ethers, keccak256, solidityPacked } from 'ethers';
import prisma from '../devio-x402-server/lib/prisma.js';

const HANDOFF_ANCHOR_ADDRESS = process.env.HANDOFF_ANCHOR_ADDRESS!;
const HANDOFF_ANCHOR_ABI = [
  'function anchorChain(bytes32 chainHash, uint256 taskCount, string memory ipfsHash)',
  'event ChainAnchored(uint256 indexed anchorIndex, bytes32 chainHash, uint256 taskCount, uint256 timestamp)',
];

async function computeMerkleRoot(handoffChain: any[]): Promise<string> {
  if (handoffChain.length === 0) return ethers.ZeroHash;

  // Hash each handoff entry
  let leaves = handoffChain.map((entry) => {
    return keccak256(
      solidityPacked(
        ['uint256', 'string', 'string', 'uint256', 'string'],
        [
          entry.id,
          entry.type,
          entry.agent_id,
          entry.timestamp,
          entry.message,
        ]
      )
    );
  });

  // Build Merkle tree (simple binary tree)
  while (leaves.length > 1) {
    const nextLevel: string[] = [];
    for (let i = 0; i < leaves.length; i += 2) {
      const left = leaves[i];
      const right = leaves[i + 1] || ethers.ZeroHash;
      nextLevel.push(keccak256(solidityPacked(['bytes32', 'bytes32'], [left, right])));
    }
    leaves = nextLevel;
  }

  return leaves[0];
}

async function anchorChain(taskId: string) {
  console.log(`🔗 Anchoring handoff chain for task ${taskId}...`);

  // Get task with handoff chain
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { assigned_agent: true },
  });

  if (!task || !task.handoff_chain) {
    console.error('❌ Task not found or no handoff chain');
    return;
  }

  // Compute Merkle root
  const chainHash = await computeMerkleRoot(task.handoff_chain as any[]);
  console.log(`✅ Merkle Root: ${chainHash}`);

  // Connect to Base Mainnet (or Sepolia for testing)
  const rpcUrl = process.env.BASE_RPC_URL;
  if (!rpcUrl) {
    throw new Error('BASE_RPC_URL environment variable is required');
  }
  const provider = new ethers.JsonRpcProvider(rpcUrl);

  // Sign tx with wallet private key
  const wallet = new ethers.Wallet(process.env.WALLET_PRIVATE_KEY!, provider);

  // Initialize contract
  const contract = new ethers.Contract(
    HANDOFF_ANCHOR_ADDRESS,
    HANDOFF_ANCHOR_ABI,
    wallet
  );

  try {
    // Submit anchor tx
    const tx = await contract.anchorChain(
      chainHash,
      (task.handoff_chain as any[]).length,
      '' // ipfsHash (optional)
    );

    console.log(`📤 Tx submitted: ${tx.hash}`);
    console.log(`🔗 View on Basescan: https://basescan.org/tx/${tx.hash}`);

    // Wait for confirmation
    const receipt = await tx.wait();
    console.log(`✅ Anchored! Block: ${receipt?.blockNumber}`);

    // Save anchor info to DB
    await prisma.task.update({
      where: { id: taskId },
      data: {
        chain_anchor_tx: tx.hash,
        chain_anchor_hash: chainHash,
        chain_anchor_block: receipt?.blockNumber ?? 0,
      },
    });

    return tx.hash;
  } catch (error) {
    console.error('❌ Anchor failed:', error);
    throw error;
  }
}

async function anchorBatch(limit: number = 10) {
  /**
   * Anchor N recently-completed tasks as a batch
   * More efficient than anchoring one-by-one
   */
  console.log(`🔗 Anchoring batch (limit: ${limit})...`);

  const tasks = await prisma.task.findMany({
    where: { status: 'completed', chain_anchor_tx: null },
    take: limit,
    orderBy: { updated_at: 'desc' },
  });

  if (tasks.length === 0) {
    console.log('✅ No tasks to anchor');
    return;
  }

  // Compute batch Merkle root (all tasks combined)
  const allHandoffs = tasks.flatMap((t) => (t.handoff_chain ?? []) as any[]);
  const batchHash = await computeMerkleRoot(allHandoffs);

  console.log(`📊 Anchoring ${tasks.length} tasks (batch hash: ${batchHash})`);

  // Submit batch anchor
  const rpcUrl = process.env.BASE_RPC_URL;
  if (!rpcUrl) {
    throw new Error('BASE_RPC_URL environment variable is required');
  }
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(process.env.WALLET_PRIVATE_KEY!, provider);
  const contract = new ethers.Contract(HANDOFF_ANCHOR_ADDRESS, HANDOFF_ANCHOR_ABI, wallet);

  const tx = await contract.anchorChain(
    batchHash,
    allHandoffs.length,
    ''
  );

  console.log(`📤 Batch tx: ${tx.hash}`);
  const receipt = await tx.wait();

  // Mark all tasks as anchored
  await Promise.all(
    tasks.map((task) =>
      prisma.task.update({
        where: { id: task.id },
        data: {
          chain_anchor_tx: tx.hash,
          chain_anchor_hash: batchHash,
          chain_anchor_block: receipt?.blockNumber ?? 0,
        },
      })
    )
  );

  console.log(`✅ Anchored ${tasks.length} tasks in tx ${tx.hash}`);
  return tx.hash;
}

// CLI
const action = process.argv[2];
const arg = process.argv[3];

if (action === 'anchor' && arg) {
  anchorChain(arg).catch(console.error);
} else if (action === 'batch') {
  const limit = arg ? parseInt(arg) : 10;
  anchorBatch(limit).catch(console.error);
} else {
  console.log('Usage:');
  console.log('  npx tsx scripts/anchor-handoff-chain.ts anchor <taskId>');
  console.log('  npx tsx scripts/anchor-handoff-chain.ts batch [limit]');
}
