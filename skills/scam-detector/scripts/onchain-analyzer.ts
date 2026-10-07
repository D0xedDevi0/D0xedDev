/**
 * Scam Detector — Onchain Analyzer
 * Fetches onchain data via Alchemy RPC and runs rule-based risk checks.
 * Uses ethers v6.
 */

import { ethers } from 'ethers';
import {
  RiskFlag,
  TokenRiskProfile,
  calculateSafetyScore,
  getRiskLevel,
  getRecommendation,
} from './risk-flags.js';
import {
  b20RiskFlags,
  checkSeizureExposure,
  inspectB20Token,
  type B20Inspection,
} from './b20-cobalt.js';

const RPC_URL = process.env.BASE_RPC_URL || 'https://mainnet.base.org';
const BASESCAN_API = 'https://api.basescan.org/api';

/**
 * Base's public RPC (and several other free endpoints) reject JSON-RPC batch arrays,
 * which ethers v6 emits by default when calls overlap. `batchMaxCount: 1` forces one
 * request per HTTP call — slower, but it is the difference between readable data and
 * a silent `null` on every parallel read.
 */
export function createBaseProvider(): ethers.JsonRpcProvider {
  return new ethers.JsonRpcProvider(RPC_URL, undefined, { batchMaxCount: 1 });
}

// Known LP lock contract addresses on Base (extend as needed)
const KNOWN_LOCK_CONTRACTS = new Set([
  '0x0000000000000000000000000000000000000000', // burn address
]);

// EIP-1967 implementation slot (proxy pattern detection)
const EIP1967_IMPL_SLOT =
  '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';

// ─── Individual checks ────────────────────────────────────────────────────────

/**
 * CRITICAL: LP tokens not locked — deployer can drain liquidity.
 */
export async function checkLpLocked(
  tokenAddress: string,
  poolAddress: string | undefined,
  provider: ethers.JsonRpcProvider
): Promise<RiskFlag> {
  const base: Omit<RiskFlag, 'detected' | 'value'> = {
    id: 'lp_not_locked',
    label: 'LP Not Locked',
    level: 'CRITICAL',
    description: 'LP Not Locked — Deployer can drain liquidity instantly',
  };

  if (!poolAddress) {
    return { ...base, detected: false };
  }

  try {
    // Minimal ERC-20 ABI for balanceOf
    const erc20Abi = ['function balanceOf(address) view returns (uint256)'];
    const lpToken = new ethers.Contract(poolAddress, erc20Abi, provider);
    const totalSupply: bigint = await lpToken.balanceOf(poolAddress).catch(() => 0n);

    // Sum balances held by known lock contracts
    let lockedBalance = 0n;
    for (const lockAddr of KNOWN_LOCK_CONTRACTS) {
      const bal: bigint = await lpToken.balanceOf(lockAddr).catch(() => 0n);
      lockedBalance += bal;
    }

    const lpLocked = totalSupply === 0n || lockedBalance > 0n;
    return { ...base, detected: !lpLocked, value: lpLocked };
  } catch {
    // Cannot determine — treat as not detected (don't penalize on uncertainty)
    return { ...base, detected: false };
  }
}

/**
 * HIGH: Contract source not verified on Basescan.
 */
export async function checkContractVerified(tokenAddress: string): Promise<RiskFlag> {
  const base: Omit<RiskFlag, 'detected' | 'value'> = {
    id: 'contract_unverified',
    label: 'Contract Unverified',
    level: 'HIGH',
    description: 'Contract source not verified on Basescan',
  };

  try {
    const url = `${BASESCAN_API}?module=contract&action=getsourcecode&address=${tokenAddress}`;
    const resp = await fetch(url);
    const json = await resp.json();
    const sourceCode: string = json?.result?.[0]?.SourceCode ?? '';
    const verified = sourceCode.length > 0;
    return { ...base, detected: !verified, value: verified };
  } catch {
    return { ...base, detected: false };
  }
}

/**
 * HIGH: Active unrestricted mint() function — infinite mint rug vector.
 */
export function checkMintFunction(
  tokenAddress: string,
  contractAbi: unknown[] | undefined
): RiskFlag {
  const base: Omit<RiskFlag, 'detected' | 'value'> = {
    id: 'mint_function',
    label: 'Mint Function Present',
    level: 'HIGH',
    description: 'Active unrestricted mint() function present — infinite mint rug vector',
  };

  if (!contractAbi) {
    return { ...base, detected: false };
  }

  const hasMint = contractAbi.some(
    (entry: any) =>
      entry.type === 'function' &&
      entry.name === 'mint' &&
      entry.stateMutability !== 'view' &&
      entry.stateMutability !== 'pure'
  );

  return { ...base, detected: hasMint, value: hasMint };
}

/**
 * HIGH: Deployer wallet < 7 days old — no history.
 */
export async function checkDeployerActivity(
  deployerAddress: string | undefined,
  provider: ethers.JsonRpcProvider
): Promise<RiskFlag> {
  const base: Omit<RiskFlag, 'detected' | 'value'> = {
    id: 'deployer_new_wallet',
    label: 'New Deployer Wallet',
    level: 'HIGH',
    description: 'Deployer wallet is less than 7 days old — no transaction history',
  };

  if (!deployerAddress) {
    return { ...base, detected: false };
  }

  try {
    const latestBlock = await provider.getBlockNumber();
    // Approximate: scan back ~7 days worth of blocks (avg 2s/block on Base = ~302,400 blocks)
    const sevenDaysBlocks = 302_400;
    const fromBlock = Math.max(0, latestBlock - sevenDaysBlocks);

    // Check tx count from genesis to fromBlock
    const oldTxCount = await provider.getTransactionCount(deployerAddress, fromBlock);
    const isNewWallet = oldTxCount === 0;

    return { ...base, detected: isNewWallet, value: isNewWallet };
  } catch {
    return { ...base, detected: false };
  }
}

/**
 * MEDIUM: Deployer holds > 20% of total supply — dump risk.
 */
export async function checkDeployerBalance(
  deployerAddress: string | undefined,
  tokenAddress: string,
  provider: ethers.JsonRpcProvider
): Promise<RiskFlag> {
  const base: Omit<RiskFlag, 'detected' | 'value'> = {
    id: 'deployer_high_balance',
    label: 'High Deployer Balance',
    level: 'MEDIUM',
    description: 'Deployer holds >20% of total supply — dump risk',
  };

  if (!deployerAddress) {
    return { ...base, detected: false };
  }

  try {
    const erc20Abi = [
      'function balanceOf(address) view returns (uint256)',
      'function totalSupply() view returns (uint256)',
    ];
    const token = new ethers.Contract(tokenAddress, erc20Abi, provider);
    const [balance, totalSupply]: [bigint, bigint] = await Promise.all([
      token.balanceOf(deployerAddress),
      token.totalSupply(),
    ]);

    if (totalSupply === 0n) return { ...base, detected: false };

    const percent = Number((balance * 100n) / totalSupply);
    return { ...base, detected: percent > 20, value: percent };
  } catch {
    return { ...base, detected: false };
  }
}

/**
 * HIGH (>80%) / MEDIUM (60–80%): Top holders concentration.
 */
export function checkHolderConcentration(
  topHolders: { address: string; percent: number }[] | undefined
): RiskFlag {
  const base: Omit<RiskFlag, 'detected' | 'value' | 'level'> = {
    id: 'holder_concentration',
    label: 'High Holder Concentration',
    description: 'Top holders control a large percentage of supply',
  };

  if (!topHolders || topHolders.length === 0) {
    return { ...base, level: 'MEDIUM', detected: false };
  }

  const total = topHolders.reduce((sum, h) => sum + h.percent, 0);

  if (total > 80) {
    return { ...base, level: 'HIGH', detected: true, value: total };
  }
  if (total > 60) {
    return { ...base, level: 'MEDIUM', detected: true, value: total };
  }
  return { ...base, level: 'LOW', detected: false, value: total };
}

/**
 * HIGH (<0.5 ETH) / MEDIUM (<1 ETH): Low initial liquidity.
 */
export function checkLiquidityAmount(liquidityEth: number | undefined): RiskFlag {
  const base: Omit<RiskFlag, 'detected' | 'value' | 'level'> = {
    id: 'low_liquidity',
    label: 'Low Liquidity',
    description: 'Initial liquidity is very low — easy to manipulate',
  };

  if (liquidityEth === undefined) {
    return { ...base, level: 'MEDIUM', detected: false };
  }

  if (liquidityEth < 0.5) {
    return { ...base, level: 'HIGH', detected: true, value: liquidityEth };
  }
  if (liquidityEth < 1) {
    return { ...base, level: 'MEDIUM', detected: true, value: liquidityEth };
  }
  return { ...base, level: 'LOW', detected: false, value: liquidityEth };
}

/**
 * CRITICAL: Honeypot — simulated sell returns 0 or reverts.
 */
export async function checkIsHoneypot(
  tokenAddress: string,
  routerAddress: string | undefined,
  provider: ethers.JsonRpcProvider
): Promise<RiskFlag> {
  const base: Omit<RiskFlag, 'detected' | 'value'> = {
    id: 'honeypot',
    label: 'Honeypot Detected',
    level: 'CRITICAL',
    description: 'Honeypot Detected — Cannot sell tokens',
  };

  if (!routerAddress) {
    return { ...base, detected: false };
  }

  try {
    // Simulate approve + sell via Aerodrome/Uniswap V2 router
    // getAmountsOut: estimate output for selling 1 token unit
    const routerAbi = [
      'function getAmountsOut(uint amountIn, address[] calldata path) view returns (uint[] memory amounts)',
    ];
    const weth = '0x4200000000000000000000000000000000000006'; // WETH on Base
    const router = new ethers.Contract(routerAddress, routerAbi, provider);
    const amounts: bigint[] = await router.getAmountsOut(
      ethers.parseUnits('1', 18),
      [tokenAddress, weth]
    );

    const isHoneypot = !amounts || amounts.length < 2 || amounts[1] === 0n;
    return { ...base, detected: isHoneypot, value: isHoneypot };
  } catch {
    // If the call reverts, it's a strong honeypot signal
    return { ...base, detected: true, value: true };
  }
}

/**
 * MEDIUM: Upgradeable proxy pattern detected (EIP-1967).
 */
export async function checkIsUpgradeableProxy(
  tokenAddress: string,
  provider: ethers.JsonRpcProvider
): Promise<RiskFlag> {
  const base: Omit<RiskFlag, 'detected' | 'value'> = {
    id: 'upgradeable_proxy',
    label: 'Upgradeable Proxy',
    level: 'MEDIUM',
    description: 'Contract uses an upgradeable proxy pattern — logic can be swapped post-launch',
  };

  try {
    const implSlotValue = await provider.getStorage(tokenAddress, EIP1967_IMPL_SLOT);
    // EIP-1967: if implementation slot is non-zero, it's a proxy
    const isProxy =
      implSlotValue !==
      '0x0000000000000000000000000000000000000000000000000000000000000000';
    return { ...base, detected: isProxy, value: isProxy };
  } catch {
    return { ...base, detected: false };
  }
}

// ─── Emoji indicator helper ───────────────────────────────────────────────────

function riskEmoji(level: RiskFlag['level']): string {
  switch (level) {
    case 'CRITICAL': return '🔴';
    case 'HIGH':     return '🟠';
    case 'MEDIUM':   return '🟡';
    case 'LOW':      return '🟢';
    default:         return '✅';
  }
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Analyze a token's onchain risk profile.
 */
export async function analyzeToken(
  tokenAddress: string,
  options?: {
    poolAddress?: string;
    routerAddress?: string;
    deployerAddress?: string;
    topHolders?: { address: string; percent: number }[];
    liquidityEth?: number;
    contractAbi?: unknown[];
    /** Accounts to test for B20 seizure exposure (holder wallets you care about). */
    holderAddresses?: string[];
  }
): Promise<TokenRiskProfile> {
  const provider = createBaseProvider();

  // Base B20 native tokens are Rust precompiles: no bytecode, no explorer source, and
  // a built-in issuer toolkit (mint, pause, policies, seizeWithMemo). Detect them first
  // so their powers are scored explicitly instead of misfiring the ERC-20 checks.
  const b20: B20Inspection = await inspectB20Token(tokenAddress, provider);
  const isB20 = b20.available && b20.isB20;

  // Run all checks (skip where data is unavailable)
  const [
    lpFlag,
    verifiedFlag,
    deployerActivityFlag,
    deployerBalanceFlag,
    honeypotFlag,
    proxyFlag,
  ] = await Promise.all([
    checkLpLocked(tokenAddress, options?.poolAddress, provider),
    checkContractVerified(tokenAddress),
    checkDeployerActivity(options?.deployerAddress, provider),
    checkDeployerBalance(options?.deployerAddress, tokenAddress, provider),
    checkIsHoneypot(tokenAddress, options?.routerAddress, provider),
    checkIsUpgradeableProxy(tokenAddress, provider),
  ]);

  if (isB20) {
    // A B20 precompile has no source to verify — flagging it as unverified would be a
    // false positive, and the same applies to the proxy-slot check.
    verifiedFlag.detected = false;
    verifiedFlag.value = 'b20-precompile';
    verifiedFlag.description =
      'B20 native token (Rust precompile) — no deployed source exists to verify; not a verification failure';
    proxyFlag.detected = false;
    proxyFlag.value = 'b20-precompile';
  }

  const mintFlag = checkMintFunction(tokenAddress, options?.contractAbi);
  const concentrationFlag = checkHolderConcentration(options?.topHolders);
  const liquidityFlag = checkLiquidityAmount(options?.liquidityEth);
  const b20Flags = b20RiskFlags(b20);

  const flags: RiskFlag[] = [
    lpFlag,
    verifiedFlag,
    mintFlag,
    deployerActivityFlag,
    deployerBalanceFlag,
    concentrationFlag,
    liquidityFlag,
    honeypotFlag,
    proxyFlag,
    ...b20Flags,
  ];

  const safetyScore = calculateSafetyScore(flags);
  const riskLevel = getRiskLevel(safetyScore);
  const recommendation = getRecommendation(safetyScore);

  const warnings = flags
    .filter((f) => f.detected)
    .map((f) => `${riskEmoji(f.level)} [${f.level}] ${f.description}`);

  if (isB20) {
    warnings.push(
      `ℹ️ [B20] Base native token (${b20.variant}) — policies: ${
        b20.policies.filter((p) => p.configured).map((p) => `${p.scope}#${p.policyId}`).join(', ') || 'all unset (open)'
      }; paused: ${b20.pausedNames.join(', ') || 'none'}; multiplier: ${b20.multiplier ?? 'n/a'}`
    );
    if (options?.holderAddresses?.length) {
      const exposure = await checkSeizureExposure(tokenAddress, options.holderAddresses, provider);
      if (exposure.available && exposure.seizable.length) {
        warnings.push(
          `🚨 [CRITICAL] B20 seizure applies to ${exposure.seizable.length}/${options.holderAddresses.length} checked holder account(s) — seizable while SEIZE_EXEMPT_POLICY denies them`
        );
      }
    }
  }

  // Log summary
  console.log(`\n🔍 Scam Analysis: ${tokenAddress}`);
  console.log(`   Safety Score : ${safetyScore}/100`);
  console.log(`   Risk Level   : ${riskLevel}`);
  console.log(`   Recommendation: ${recommendation}`);
  if (isB20) console.log(`   Base B20     : yes (${b20.variant} variant, native precompile)`);
  if (warnings.length > 0) {
    console.log('   Warnings:');
    warnings.forEach((w) => console.log(`     ${w}`));
  } else {
    console.log('   ✅ No risk flags detected.');
  }

  return {
    tokenAddress,
    safetyScore,
    riskLevel,
    flags,
    warnings,
    recommendation,
    analyzedAt: new Date().toISOString(),
    ...(isB20 ? { b20 } : {}),
  };
}
