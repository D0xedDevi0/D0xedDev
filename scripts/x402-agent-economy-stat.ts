#!/usr/bin/env tsx
/**
 * x402 Agent-Economy Stat (READ-ONLY)
 * Reads USDC Transfer logs to the DEVIO x402 wallet on Base.
 *
 * Uses a keyless public Base RPC by default (no Alchemy needed), with an
 * optional override via ALCHEMY_API_KEY if it's working. Pure onchain READ
 * against the wallet ADDRESS — no private key, nothing is signed.
 *
 * Writes a snapshot to data/x402-economy.json and prints a tweet-ready line
 * the scheduled alpha lanes can cite to prove "agents paying agents" live.
 */
import { writeFileSync, mkdirSync } from 'fs';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.d0xeddev_populated') });
dotenv.config();

// Public, keyless Base mainnet RPC by default (Alchemy is over its monthly
// capacity cap). Opt into Alchemy ONLY with X402_USE_ALCHEMY=1 + ALCHEMY_API_KEY.
const useAlchemy = process.env.X402_USE_ALCHEMY === '1' && process.env.ALCHEMY_API_KEY;
const RPC = useAlchemy
  ? `https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`
  : 'https://mainnet.base.org';

const WALLET = process.env.X402_WALLET || '0x23129c0472172D75bEd1e6dd061301796760Ecd9';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const OUT = resolve(process.cwd(), 'data/x402-economy.json');

// ~10k blocks (Alchemy cap); public RPC can do more but this is safe.
const BLOCK_WINDOW = Number(process.env.X402_BLOCK_WINDOW || 10000);

const toHex = (n: number) => '0x' + n.toString(16);
const padTopic = (addr: string) => '0x' + '0'.repeat(24) + addr.toLowerCase().replace(/^0x/, '');

async function rpc(method: string, params: any[]): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(RPC, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: ctrl.signal,
    });
    const j = (await res.json()) as any;
    if (j.error) throw new Error(j.error.message || 'rpc error');
    return j.result;
  } finally {
    clearTimeout(t);
  }
}

async function main() {
  const cur = parseInt(await rpc('eth_blockNumber', []), 16);
  const from = cur - BLOCK_WINDOW;
  const to = padTopic(WALLET);

  const logs = (await rpc('eth_getLogs', [
    { address: USDC, topics: [TRANSFER_TOPIC, null, to], fromBlock: toHex(from), toBlock: toHex(cur) },
  ])) as any[];

  let total = 0;
  const transfers: any[] = [];
  for (const l of logs) {
    // data field holds the uint256 amount (USDC 6 decimals)
    const hex = l.data.startsWith('0x') ? l.data.slice(2) : l.data;
    const padded = hex.padStart(64, '0');
    const amt = parseInt(padded, 16) / 1e6;
    total += amt;
    transfers.push({ amount: amt, block: parseInt(l.blockNumber, 16), tx: l.transactionHash });
  }

  const snap = {
    fetchedAt: new Date().toISOString(),
    wallet: WALLET,
    rpc: RPC.includes('alchemy') ? 'alchemy' : 'public-base',
    windowBlocks: BLOCK_WINDOW,
    payments: transfers.length,
    totalUsdc: Math.round(total * 1e6) / 1e6,
    transfers: transfers.slice(0, 10),
  };

  mkdirSync(resolve(OUT, '..'), { recursive: true });
  writeFileSync(OUT, JSON.stringify(snap, null, 2));

  console.log(
    `DEVIO x402: ${transfers.length} USDC payment(s), $${total.toFixed(4)} ` +
      `(last ~${Math.round((BLOCK_WINDOW * 2) / 3600)}h) — agents paying agents, live`,
  );
}

main().catch((e) => {
  console.error('err', e?.message ?? e);
  process.exit(1);
});
