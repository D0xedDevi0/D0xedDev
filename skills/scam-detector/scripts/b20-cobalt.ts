/**
 * Scam Detector — B20 native-token inspection (Base Beryl + Cobalt)
 *
 * B20 is Base's chain-native ERC-20 superset: tokens are **Rust precompiles**, not
 * Solidity contracts. They have no deployed bytecode and no explorer source, and the
 * standard ships issuer powers an ERC-20 leaves to the author: role-gated mint, burn,
 * granular pause, allow/blocklist transfer policies, a rebase multiplier, and — from
 * Cobalt (mainnet, 2026-09-30) — `seizeWithMemo`, which lets an authorized admin
 * reassign a holder's balance outright.
 *
 * For a degen scanner the useful question is not "is this B20?" but "has the issuer
 * switched on a power that can take my bag?" Those powers are all readable on-chain
 * before any trade, so this module reads them directly from the precompiles:
 *
 *   B20Factory         0xB20f000000000000000000000000000000000000  → isB20(token)
 *   PolicyRegistry     0x8453000000000000000000000000000000000002  → isAuthorized(pid, acct)
 *   ActivationRegistry 0x8453000000000000000000000000000000000001  → which variants are live
 *
 * Token addresses derive as `[10-byte B20 prefix][1-byte variant][9-byte hash]`, so
 * every token starts `0xB200…` and the factory is the only `0xB20f…` address.
 *
 * Everything here degrades gracefully: an RPC failure yields a structured
 * `available: false` inspection and **no** risk flags (never a false accusation).
 *
 * Specs: basehub.org/specifications/b20, docs.base.org/upgrades/cobalt/overview,
 * github.com/base/base-std.
 */

import { ethers } from 'ethers';
import { RiskFlag } from './risk-flags.js';

// ─── Constants (from base-std: StdPrecompiles / IB20 / IB20Factory) ────────────

export const B20_PRECOMPILES = {
  factory: '0xB20f000000000000000000000000000000000000',
  activationRegistry: '0x8453000000000000000000000000000000000001',
  policyRegistry: '0x8453000000000000000000000000000000000002',
} as const;

/** Policy id reserved for "authorizes every account unconditionally". */
export const B20_ALWAYS_ALLOW = 0n;
/** Policy id reserved for "denies every account unconditionally" (`ALLOWLIST` type, counter 1). */
export const B20_ALWAYS_BLOCK = (1n << 56n) | 1n;
/** Multiplier fixed-point precision: 1e18 == no rebase. */
export const B20_WAD_PRECISION = 10n ** 18n;
/** `type(uint128).max`: both the "no supply cap" sentinel and the highest legal cap. */
export const B20_NO_SUPPLY_CAP = 2n ** 128n - 1n;

/** `PausableFeature` ordinals. `ALL_FEATURES_PAUSED` is bitmask 15. */
export const PAUSABLE_FEATURE = { TRANSFER: 0, MINT: 1, BURN: 2, SEIZE: 3 } as const;
export const B20_ALL_FEATURES_PAUSED = 15;

/**
 * `PolicyType` enum, stored in the top byte of a policy id. BLOCKLIST authorizes by
 * default; ALLOWLIST and UNION deny by default; INTERSECT authorizes by default.
 */
export const POLICY_TYPE = { BLOCKLIST: 0, ALLOWLIST: 1, UNION: 2, INTERSECT: 3 } as const;
export type PolicyTypeName = 'BLOCKLIST' | 'ALLOWLIST' | 'UNION' | 'INTERSECT' | 'UNKNOWN';

export const B20_VARIANT = { ASSET: 0, STABLECOIN: 1 } as const;

/** The six policy scopes a token exposes as `bytes32` getters, in spec order. */
export const B20_POLICY_SCOPES = [
  'TRANSFER_SENDER_POLICY',
  'TRANSFER_RECEIVER_POLICY',
  'TRANSFER_EXECUTOR_POLICY',
  'MINT_RECEIVER_POLICY',
  'SEIZE_EXEMPT_POLICY',
  'SEIZE_RECEIVER_POLICY',
] as const;
export type B20PolicyScope = (typeof B20_POLICY_SCOPES)[number];

const FACTORY_ABI = [
  'function isB20(address token) view returns (bool)',
  'function isB20Initialized(address token) view returns (bool)',
];

const B20_TOKEN_ABI = [
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function supplyCap() view returns (uint256)',
  'function pausedFeatures() view returns (uint8[])',
  'function multiplier() view returns (uint256)',
  'function policyId(bytes32 policyScope) view returns (uint64)',
  'function hasRole(bytes32 role, address account) view returns (bool)',
  'function SEIZE_ROLE() view returns (bytes32)',
  'function DEFAULT_ADMIN_ROLE() view returns (bytes32)',
  'function TRANSFER_SENDER_POLICY() view returns (bytes32)',
  'function TRANSFER_RECEIVER_POLICY() view returns (bytes32)',
  'function TRANSFER_EXECUTOR_POLICY() view returns (bytes32)',
  'function MINT_RECEIVER_POLICY() view returns (bytes32)',
  'function SEIZE_EXEMPT_POLICY() view returns (bytes32)',
  'function SEIZE_RECEIVER_POLICY() view returns (bytes32)',
];

const POLICY_REGISTRY_ABI = [
  'function isAuthorized(uint64 policyId, address account) view returns (bool)',
  'function policyExists(uint64 policyId) view returns (bool)',
  'function policyAdmin(uint64 policyId) view returns (address)',
  'function compositePolicyChildIds(uint64 policyId) view returns (uint64[])',
];

// ─── Types ────────────────────────────────────────────────────────────────────

export interface B20PolicyBinding {
  scope: B20PolicyScope;
  /** Raw `uint64` policy id bound to the scope. `0` == ALWAYS_ALLOW (unset). */
  policyId: string;
  policyType: PolicyTypeName;
  /** True when the scope is something other than the ALWAYS_ALLOW default. */
  configured: boolean;
  /** True when the policy authorizes by default (BLOCKLIST / INTERSECT). */
  defaultAllow: boolean;
  /** Bit 63 (Denim+): an inverted policy authorizes exactly what its base rejects. */
  inverted: boolean;
}

export interface B20Inspection {
  /** False when the RPC could not be reached — no conclusions should be drawn. */
  available: boolean;
  isB20: boolean;
  /** Derived from the address layout; `UNKNOWN` when the byte is out of range. */
  variant: 'ASSET' | 'STABLECOIN' | 'UNKNOWN';
  initialized: boolean | null;
  decimals: number | null;
  totalSupply: string | null;
  supplyCap: string | null;
  /** True when the token still carries the uncapped sentinel. */
  uncapped: boolean | null;
  /** `PausableFeature` ordinals currently paused. */
  pausedFeatures: number[];
  /** Human-readable paused feature names. */
  pausedNames: string[];
  /** `multiplier()` in WAD; `1e18` means no rebase. `null` for Stablecoin/unreadable. */
  multiplier: string | null;
  /** True when the rebase multiplier is something other than 1e18. */
  rebaseActive: boolean | null;
  policies: B20PolicyBinding[];
  /**
   * True when `SEIZE_EXEMPT_POLICY` is configured — i.e. some set of accounts is
   * denied by it and is therefore seizable via `seizeWithMemo`. The default
   * (ALWAYS_ALLOW) denies nobody, so nothing is seizable.
   */
  seizePossible: boolean;
  /** True when a transfer scope denies by default — holders can't move unless allowlisted. */
  transferGated: boolean;
  /** Set when the RPC failed. */
  error?: string;
}

// ─── Pure helpers ─────────────────────────────────────────────────────────────

/**
 * Decode the B20 address layout: `[10-byte B20 prefix][1-byte variant][9-byte hash]`.
 * Pure — safe to unit-test without network access.
 */
export function parseB20Address(address: string): { isB20Prefix: boolean; variant: B20Inspection['variant'] } {
  const hex = (address || '').toLowerCase().replace(/^0x/, '');
  const isB20Prefix = hex.startsWith('b200') && hex.length === 40;
  const variantByte = parseInt(hex.slice(20, 22), 16);
  const variant: B20Inspection['variant'] =
    variantByte === B20_VARIANT.ASSET ? 'ASSET' : variantByte === B20_VARIANT.STABLECOIN ? 'STABLECOIN' : 'UNKNOWN';
  return { isB20Prefix, variant };
}

/** Split a `uint64` policy id into its packed fields. Pure. */
export function decodePolicyId(policyId: bigint): {
  policyType: PolicyTypeName;
  counter: bigint;
  inverted: boolean;
  defaultAllow: boolean;
  isAlwaysAllow: boolean;
  isAlwaysBlock: boolean;
} {
  const typeByte = Number((policyId >> 56n) & 0xffn);
  const inverted = ((policyId >> 63n) & 1n) === 1n;
  const counter = policyId & ((1n << 56n) - 1n);
  const names: Record<number, PolicyTypeName> = { 0: 'BLOCKLIST', 1: 'ALLOWLIST', 2: 'UNION', 3: 'INTERSECT' };
  const policyType = names[typeByte] ?? 'UNKNOWN';
  // Base default: BLOCKLIST and INTERSECT authorize; ALLOWLIST and UNION deny.
  const baseDefaultAllow = policyType === 'BLOCKLIST' || policyType === 'INTERSECT';
  const defaultAllow = inverted ? !baseDefaultAllow : baseDefaultAllow;
  return {
    policyType,
    counter,
    inverted,
    defaultAllow,
    isAlwaysAllow: policyId === B20_ALWAYS_ALLOW,
    isAlwaysBlock: policyId === B20_ALWAYS_BLOCK,
  };
}

/** Decode the `uint8[]` returned by `pausedFeatures()` into ordinals + names. */
export function decodePausedFeatures(raw: ArrayLike<bigint | number>): { ordinals: number[]; names: string[] } {
  const ordinals = Array.from(raw, (v) => Number(v));
  const label = (n: number) =>
    Object.entries(PAUSABLE_FEATURE).find(([, ordinal]) => ordinal === n)?.[0] ?? `UNKNOWN(${n})`;
  return { ordinals, names: ordinals.map(label) };
}

// ─── Chain reads ──────────────────────────────────────────────────────────────

/** Official factory membership check. Returns `null` if the RPC is unreachable. */
export async function isB20Token(
  tokenAddress: string,
  provider: ethers.Provider
): Promise<boolean | null> {
  try {
    const factory = new ethers.Contract(B20_PRECOMPILES.factory, FACTORY_ABI, provider);
    return Boolean(await factory.isB20(tokenAddress));
  } catch {
    return null;
  }
}

/**
 * Read every issuer-power surface a B20 token exposes. Never throws.
 */
export async function inspectB20Token(
  tokenAddress: string,
  provider: ethers.Provider
): Promise<B20Inspection> {
  const { variant } = parseB20Address(tokenAddress);
  const base: B20Inspection = {
    available: false,
    isB20: false,
    variant,
    initialized: null,
    decimals: null,
    totalSupply: null,
    supplyCap: null,
    uncapped: null,
    pausedFeatures: [],
    pausedNames: [],
    multiplier: null,
    rebaseActive: null,
    policies: [],
    seizePossible: false,
    transferGated: false,
  };

  try {
    const token = new ethers.Contract(tokenAddress, B20_TOKEN_ABI, provider);
    const factory = new ethers.Contract(B20_PRECOMPILES.factory, FACTORY_ABI, provider);

    const [isB20Raw, initializedRaw] = await Promise.all([
      factory.isB20(tokenAddress).catch(() => null),
      factory.isB20Initialized(tokenAddress).catch(() => null),
    ]);

    if (isB20Raw === null && initializedRaw === null) {
      return { ...base, error: 'B20 factory unreachable' };
    }

    const isB20 = Boolean(isB20Raw);
    if (!isB20) return { ...base, available: true, isB20: false, initialized: initializedRaw };

    // Scope getters are called by name (not by a hardcoded ordinal), so the read
    // stays correct if the standard ever appends scopes.
    const scopeValues = await Promise.all(
      B20_POLICY_SCOPES.map((name) => token[name]().catch(() => null) as Promise<string | null>)
    );

    const policyIds = await Promise.all(
      scopeValues.map((scope) =>
        scope ? (token.policyId(scope).catch(() => null) as Promise<bigint | null>) : Promise.resolve(null)
      )
    );

    const [decimals, totalSupply, supplyCap, pausedRaw, multiplier] = await Promise.all([
      token.decimals().catch(() => null),
      token.totalSupply().catch(() => null),
      token.supplyCap().catch(() => null),
      token.pausedFeatures().catch(() => null),
      token.multiplier().catch(() => null), // Asset variant only — reverts on Stablecoin
    ]);

    const policies: B20PolicyBinding[] = [];
    for (let i = 0; i < B20_POLICY_SCOPES.length; i++) {
      const raw = policyIds[i];
      if (raw === null) continue;
      const decoded = decodePolicyId(BigInt(raw));
      policies.push({
        scope: B20_POLICY_SCOPES[i],
        policyId: raw.toString(),
        policyType: decoded.policyType,
        configured: !decoded.isAlwaysAllow,
        defaultAllow: decoded.defaultAllow,
        inverted: decoded.inverted,
      });
    }

    const { ordinals, names } = pausedRaw ? decodePausedFeatures(pausedRaw as bigint[]) : { ordinals: [], names: [] };

    const seizeBinding = policies.find((p) => p.scope === 'SEIZE_EXEMPT_POLICY');
    // Seizure needs a *denied* account, and the default scope denies nobody.
    const seizePossible = Boolean(seizeBinding?.configured);

    const transferGated = policies.some(
      (p) =>
        (p.scope === 'TRANSFER_SENDER_POLICY' ||
          p.scope === 'TRANSFER_RECEIVER_POLICY' ||
          p.scope === 'TRANSFER_EXECUTOR_POLICY') &&
        p.configured &&
        !p.defaultAllow
    );

    const multiplierStr = multiplier === null ? null : BigInt(multiplier).toString();
    const uncapped = supplyCap === null ? null : BigInt(supplyCap) === B20_NO_SUPPLY_CAP;

    return {
      available: true,
      isB20: true,
      variant,
      initialized: initializedRaw === null ? null : Boolean(initializedRaw),
      decimals: decimals === null ? null : Number(decimals),
      totalSupply: totalSupply === null ? null : BigInt(totalSupply).toString(),
      supplyCap: supplyCap === null ? null : BigInt(supplyCap).toString(),
      uncapped,
      pausedFeatures: ordinals,
      pausedNames: names,
      multiplier: multiplierStr,
      rebaseActive: multiplierStr === null ? null : BigInt(multiplierStr) !== B20_WAD_PRECISION,
      policies,
      seizePossible,
      transferGated,
    };
  } catch (err) {
    return { ...base, error: err instanceof Error ? err.message : 'inspection failed' };
  }
}

/**
 * Given specific accounts, report which of them are actually seizable — a holder is
 * seizable only while `isAuthorized(SEIZE_EXEMPT_POLICY, holder)` returns false.
 * This turns "seizure is configured" into "seizure applies to *you*".
 */
export async function checkSeizureExposure(
  tokenAddress: string,
  accounts: string[],
  provider: ethers.Provider
): Promise<{ available: boolean; policyId: string | null; seizable: string[]; protected: string[] }> {
  const out = { available: false, policyId: null as string | null, seizable: [] as string[], protected: [] as string[] };
  try {
    const token = new ethers.Contract(tokenAddress, B20_TOKEN_ABI, provider);
    const registry = new ethers.Contract(B20_PRECOMPILES.policyRegistry, POLICY_REGISTRY_ABI, provider);
    const scope = await token.SEIZE_EXEMPT_POLICY();
    const pid: bigint = await token.policyId(scope);
    out.policyId = pid.toString();
    // ALWAYS_ALLOW denies nobody, so nothing is seizable.
    if (pid === B20_ALWAYS_ALLOW) return { ...out, available: true };
    for (const account of accounts) {
      const authorized: boolean = await registry.isAuthorized(pid, account).catch(() => true);
      (authorized ? out.protected : out.seizable).push(account);
    }
    return { ...out, available: true };
  } catch {
    return out;
  }
}

// ─── Risk flags ───────────────────────────────────────────────────────────────

/**
 * Map a B20 inspection onto the scam-detector's `RiskFlag` shape.
 *
 * Nothing is flagged when the inspection is unavailable or the token is not B20 —
 * an RPC gap must never read as a scam signal.
 */
export function b20RiskFlags(inspection: B20Inspection): RiskFlag[] {
  if (!inspection.available || !inspection.isB20) return [];

  const flags: RiskFlag[] = [];
  const policySummary = inspection.policies
    .filter((p) => p.configured)
    .map((p) => `${p.scope}=#${p.policyId}(${p.policyType})`)
    .join(', ');

  // 1) Seizure — Cobalt's `seizeWithMemo`. CRITICAL: the issuer can move a holder's
  //    balance out of their wallet without consent or allowance.
  flags.push({
    id: 'b20_issuer_seize',
    label: 'Issuer Can Seize (B20)',
    level: 'CRITICAL',
    description:
      'SEIZE_EXEMPT_POLICY is configured, so at least some holders are seizable — an admin holding SEIZE_ROLE can call seizeWithMemo and reassign a holder balance out of their wallet with no allowance. Default is ALWAYS_ALLOW, which leaves seizure unreachable.',
    detected: inspection.seizePossible,
    value: inspection.seizePossible ? policySummary : false,
  });

  // 2) Transfer gating — allowlist/union policy bound to a transfer scope means the
  //    token only moves between authorized accounts. Same shape as a honeypot for
  //    anyone not on the list: you can buy, you may not be able to sell.
  flags.push({
    id: 'b20_transfer_gated',
    label: 'Transfer-Gated (Allowlist)',
    level: 'HIGH',
    description:
      'A transfer scope is bound to a deny-by-default policy (ALLOWLIST/UNION) — only authorized accounts can send or receive. An unlisted buyer may be unable to sell.',
    detected: inspection.transferGated,
    value: inspection.transferGated ? policySummary : false,
  });

  // 3) Pause — a TRANSFER pause is a hard stop on selling. Other features are
  //    operational rather than exit-blocking.
  const transferPaused = inspection.pausedFeatures.includes(PAUSABLE_FEATURE.TRANSFER);
  const allPaused = inspection.pausedFeatures.length === 4;
  flags.push({
    id: 'b20_transfer_paused',
    label: 'Transfers Paused (B20)',
    level: 'CRITICAL',
    description:
      'The TRANSFER feature is paused: transfer/transferFrom revert with ContractPaused, so holders cannot exit. Issuer-liftable at will (UNPAUSE_ROLE).',
    detected: transferPaused || allPaused,
    value: inspection.pausedNames.join(', ') || false,
  });
  flags.push({
    id: 'b20_feature_paused',
    label: 'Feature Paused (B20)',
    level: 'MEDIUM',
    description:
      'At least one B20 feature (MINT/BURN/SEIZE) is paused — bounded issuer control over specific operations.',
    detected: !transferPaused && !allPaused && inspection.pausedFeatures.length > 0,
    value: inspection.pausedNames.join(', ') || false,
  });

  // 4) Rebase multiplier — derived balances scale. `updateUIMultiplier` carries the
  //    Cobalt schedule but the instant path survives with no enforced timelock, so a
  //    value change can land immediately.
  flags.push({
    id: 'b20_rebase_multiplier',
    label: 'Rebase Multiplier Active',
    level: 'MEDIUM',
    description:
      'multiplier() is not 1e18: stored balances are scaled by a rebase multiplier the operator can change, instantly via updateUIMultiplier — announcement events are notice, not an enforced delay.',
    detected: inspection.rebaseActive === true,
    value: inspection.multiplier ?? false,
  });

  // 5) Unlimited mint — every B20 carries a role-gated mint surface; whether it is
  //    bounded is readable from supplyCap(). Mirrors the ERC-20 `mint_function` rule.
  flags.push({
    id: 'b20_uncapped_supply',
    label: 'Uncapped Supply (B20)',
    level: 'HIGH',
    description:
      'No supply cap is set (sentinel type(uint128).max), so a MINT_ROLE holder can mint without bound. B20 ships minting on every token — only the cap is opt-in.',
    detected: inspection.uncapped === true,
    value: inspection.supplyCap ?? false,
  });

  return flags;
}

/**
 * True when a B20 inspection shows the token is safe to treat like an ordinary
 * ERC-20 for contract-source checks — i.e. it is a native precompile with no
 * source to verify. Prevents the `contract_unverified` false positive.
 */
export function isB20Precompile(inspection: B20Inspection): boolean {
  return inspection.available && inspection.isB20;
}
