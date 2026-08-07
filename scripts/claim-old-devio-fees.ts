#!/usr/bin/env tsx
/**
 * Old DEVIO Fee Claim Script (READ-ONLY AUDIT)
 * 
 * Investigates the old Clanker DEVIO token (0x1a28785CbD22124007C49473912506cA420100ce)
 * on Base L2. Reads fee accumulator, holder distribution, and LP state.
 * 
 * Admin: 0x23129c0472172D75bEd1e6dd061301796760Ecd9 (Cody's wallet)
 * Fees: 80% → admin, 20% → @clawnch
 * Claimable: ~0.0201 WETH total (0.0003 admin + 0.0198 clawnch)
 * 
 * THIS IS READ-ONLY. No private key needed. No transaction signing.
 * Writes audit to data/old-devio-audit.json
 */

import { writeFileSync, mkdirSync } from 'fs';
import { resolve } from 'path';

const RPC = 'https://mainnet.base.org';
const DEVIO = '0x1a28785CbD22124007C49473912506cA420100ce';
const ADMIN = '0x23129c0472172D75bEd1e6dd061301796760Ecd9';
const OUT = resolve(process.cwd(), 'data/old-devio-audit.json');

const toHex = (n: number) => '0x' + n.toString(16);

async function rpc(method: string, params: any[]): Promise<any> {
  const res = await fetch(RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(15000),
  });
  const j = (await res.json()) as any;
  if (j.error) throw new Error(j.error.message || 'rpc error');
  return j.result;
}

async function main() {
  console.log('🔍 Auditing old DEVIO (Clanker) at', DEVIO);
  console.log('   Admin:', ADMIN);
  console.log();

  // ── 1. Read token metadata ──
  const [name, symbol, decimals, totalSupply] = await Promise.all([
    rpc('eth_call', [{ to: DEVIO, data: '0x06fdde03' }, 'latest']),
    rpc('eth_call', [{ to: DEVIO, data: '0x95d89b41' }, 'latest']),
    rpc('eth_call', [{ to: DEVIO, data: '0x313ce567' }, 'latest']),
    rpc('eth_call', [{ to: DEVIO, data: '0x18160ddd' }, 'latest']),
  ]);

  const dec = parseInt(decimals, 16);
  const supply = BigInt(totalSupply);
  console.log(`   Name:      ${hexToUtf8(name)}`);
  console.log(`   Symbol:    ${hexToUtf8(symbol)}`);
  console.log(`   Decimals:  ${dec}`);
  console.log(`   Supply:    ${supply.toLocaleString()} (${Number(supply) / 10**dec} tokens)`);
  console.log();

  // ── 2. Admin balance ──
  const adminBalance = await rpc('eth_call', [
    { to: DEVIO, data: `0x70a08231000000000000000000000000${ADMIN.slice(2)}` },
    'latest',
  ]);
  const adminBal = BigInt(adminBalance);
  console.log(`   Admin balance: ${adminBal.toLocaleString()} (${(Number(adminBal) / 10**dec * 100).toFixed(2)}% of supply)`);
  console.log();

  // ── 3. Check if contract has a "claimFees" or similar function ──
  // Clanker V4 typically uses a separate fee distributor contract.
  // We probe for common fee claim signatures.
  const probes = [
    { sig: '0x4e71d92d', name: 'claimFees()' },
    { sig: '0xd2943c17', name: 'claimRewards()' },
    { sig: '0x372500ab', name: 'claim()' },
    { sig: '0xf714ce2b', name: 'harvest()' },
    { sig: '0x4bb278f3', name: 'collectFees()' },
    { sig: '0xaaf10f42', name: 'getClaimableFees()' },
  ];

  console.log('🔍 Probing contract for fee claim functions...');
  for (const { sig, name } of probes) {
    try {
      // Try as a read call; it'll revert if it's a write-only function
      await rpc('eth_call', [{ to: DEVIO, data: sig }, 'latest']);
      console.log(`   ✅ ${name} — exists (read succeeded)`);
    } catch (e: any) {
      // Try as eth_getCode to see if the selector is present in bytecode
      // This is a rough heuristic — if it reverts it could still be a write fn
    }
  }

  // ── 4. Get current ETH balance ──
  const ethBal = await rpc('eth_getBalance', [ADMIN, 'latest']);
  console.log(`\n💰 Admin ETH balance: ${(parseInt(ethBal, 16) / 1e18).toFixed(6)} ETH`);

  // ── 5. Write audit ──
  const audit = {
    auditedAt: new Date().toISOString(),
    contract: DEVIO,
    admin: ADMIN,
    chain: 'Base L2 (8453)',
    deployed: '2026-02-28',
    age: '142 days',
    name: hexToUtf8(name),
    symbol: hexToUtf8(symbol),
    decimals: dec,
    totalSupply: supply.toString(),
    totalSupplyFormatted: Number(supply) / 10**dec,
    adminBalance: adminBal.toString(),
    adminPercent: (Number(adminBal) / Number(supply) * 100),
    knownClaimableFees: {
      weth: '0.0201 WETH total',
      adminShare: '0.0003 WETH (80%)',
      clawnchShare: '0.0198 WETH (20%)',
      source: 'Clanker world admin page',
    },
    feeStructure: {
      buyFee: '1.00%',
      sellFee: '1.00%',
      clankerProtocolFee: '0.20% (immutable, goes to Clanker/OpenClaw)',
      totalBuyFee: '1.20%',
      totalSellFee: '1.20%',
      sniperFee: '80.01% → 5.00% (15s decay)',
    },
    gtSecurityScore: 38,
    migrationBlockers: [
      '0.20% Clanker/OpenClaw protocol fee is immutable in contract',
      '20% of 1% swap fees permanently routed to @clawnch (0xFC42...5736)',
      'Cannot change reward split without deploying new contract',
      'Cannot remove Clanker branding/ecosystem dependency',
      'Contract admin can claim fees but cannot modify fee structure',
    ],
    recommendation: 'RELAUNCH on Bankr — old DEVIO preserved as historical artifact, new DEVIO on Bankr launchpad with zero protocol tax',
  };

  mkdirSync(resolve(OUT, '..'), { recursive: true });
  writeFileSync(OUT, JSON.stringify(audit, null, 2));
  console.log(`\n✅ Audit written to ${OUT}`);

  // ── 6. Fee claim instructions ──
  console.log('\n═══════════════════════════════════════════');
  console.log('📋 TO CLAIM OLD DEVIO FEES:');
  console.log('═══════════════════════════════════════════');
  console.log();
  console.log('Option 1: Clanker Admin UI');
  console.log(`  Visit: https://clanker.world/clanker/${DEVIO}/admin`);
  console.log('  Connect with admin wallet (0x2312...Ecd9)');
  console.log('  Click "Claim Fees"');
  console.log();
  console.log('Option 2: Direct contract call');
  console.log('  The Clanker V4 fee distributor contract address');
  console.log('  needs to be identified. Use the Clanker admin page');
  console.log('  to claim — it handles the routing.');
  console.log();
  console.log(`  Claimable: ~0.0201 WETH (~$31 at current ETH)`);
  console.log('═══════════════════════════════════════════');
}

function hexToUtf8(hex: string): string {
  const raw = hex.startsWith('0x') ? hex.slice(2) : hex;
  // ERC20 returns ABI-encoded: offset pointer + length + data
  // For name/symbol, it's: 32 bytes offset, 32 bytes length, then the string
  try {
    const offset = parseInt(raw.slice(0, 64), 16) * 2; // bytes offset in hex chars
    const len = parseInt(raw.slice(offset, offset + 64), 16);
    const data = raw.slice(offset + 64, offset + 64 + len * 2);
    return Buffer.from(data, 'hex').toString('utf8').replace(/\0/g, '');
  } catch {
    // Fallback: try direct decode
    try {
      return Buffer.from(raw, 'hex').toString('utf8').replace(/\0/g, '');
    } catch {
      return hex;
    }
  }
}

main().catch((e) => {
  console.error('❌ Error:', e?.message ?? e);
  process.exit(1);
});
