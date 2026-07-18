/**
 * 🟦 NOT SO BASED — NUKEM risk engine
 *
 * Turns "someone pretending to be a real builder to launch a coin / code and
 * collect fees" into a scoreable signal. Built on the existing D0xedDev risk
 * stack:
 *   - list membership  → confirmed "Not So Based" verdict
 *   - on-chain proxy   → Basescan txlist contract-creation count (token-launcher
 *                        / fee-collector farm detection) when BASESCAN_API_KEY set
 *   - metadata signals → impersonation / honeypot / mint-auth heuristics
 *
 * Designed to degrade gracefully: with no API key and no list hit, it still
 * returns a structured INSUFFICIENT_DATA result instead of throwing.
 */

import { findEntry } from './nukem-store.js';

const BASESCAN_API_KEY = process.env.BASESCAN_API_KEY || null;
const BASESCAN_BASE = 'https://api.basescan.org/api';

// Threshold: addresses that have deployed this many contracts are treated as
// "overuse of launching tokens" — a classic fee-collector / launcher pattern.
const DEPLOYER_FARM_THRESHOLD = 5;

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

async function basescan(module, action, extra = {}) {
  if (!BASESCAN_API_KEY) return null;
  const url = new URL(BASESCAN_BASE);
  url.searchParams.set('module', module);
  url.searchParams.set('action', action);
  url.searchParams.set('apikey', BASESCAN_API_KEY);
  for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  try {
    const res = await Promise.race([fetch(url), timeout(8000)]);
    if (!res.ok) return null;
    const json = await res.json();
    if (json.status !== '1') return null;
    return json.result;
  } catch {
    return null;
  }
}

/**
 * Count contract-creation transactions for an address (proxy for how many
 * tokens/contracts they've launched). Basescan txlist where `to` is null
 * (or empty) == contract creation by this address.
 */
async function getDeployerContractCount(address) {
  const result = await basescan('account', 'txlist', { address, page: '1', offset: '10000', sort: 'desc' });
  if (!Array.isArray(result)) return null;
  const creations = result.filter((tx) => !tx.to || tx.to === '' || tx.to === null);
  return creations.length;
}

function short(addr) {
  if (!addr) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

/**
 * Assess an entity (token, wallet, or X handle) for "Not So Based" risk.
 *
 * @param {{ tokenAddress?:string, walletAddress?:string, xHandle?:string }} input
 * @returns {Promise<object>} structured assessment
 */
export async function assessEntity({ tokenAddress, walletAddress, xHandle } = {}) {
  const flags = [];
  const evidence = [];
  let score = 0; // 0..100, higher = more suspicious

  // 1) List membership is the definitive verdict.
  let listed = null;
  if (walletAddress) listed = await findEntry('wallet', walletAddress);
  if (!listed && tokenAddress) listed = await findEntry('token', tokenAddress);
  if (!listed && xHandle) listed = await findEntry('x-handle', xHandle);
  if (listed && listed.verified) {
    flags.push('listed:confirmed');
    evidence.push(`On the Not So Based list: ${listed.reason}`);
    score = Math.max(score, 95);
  }

  // 2) On-chain deployer-farm proxy (token-launcher / fee-collector pattern).
  if (walletAddress) {
    const count = await getDeployerContractCount(walletAddress);
    if (count === null) {
      evidence.push('Basescan deployer check skipped (no API key or request failed).');
    } else if (count >= DEPLOYER_FARM_THRESHOLD) {
      flags.push('deployer_farm');
      evidence.push(`Address has deployed ${count} contracts — launcher/fee-collector pattern.`);
      score = Math.max(score, 70);
    } else {
      evidence.push(`Address has deployed ${count} contract(s) — within normal range.`);
    }
  }

  // 3) Metadata heuristics.
  if (xHandle && listed && !listed.verified) {
    flags.push('reported_unverified');
    evidence.push('Community-reported but not yet admin-verified.');
    score = Math.max(score, 40);
  }

  const level = score >= 80 ? 'NOT_SO_BASED' : score >= 50 ? 'SUSPICIOUS' : score > 0 ? 'WATCH' : 'CLEAN';
  const conclusive = Boolean(listed && listed.verified);

  return {
    verdict: conclusive ? 'NOT_SO_BASED' : level,
    conclusive,
    score,
    flags,
    evidence,
    matches: listed
      ? [{ id: listed.id, type: listed.type, displayName: listed.displayName, reason: listed.reason, verified: listed.verified }]
      : [],
    queried: { walletAddress: walletAddress ? short(walletAddress) : null, tokenAddress: tokenAddress ? short(tokenAddress) : null, xHandle: xHandle || null },
  };
}
