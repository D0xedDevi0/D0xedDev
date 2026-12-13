/**
 * Revenue accounting for the /api/revenue payload.
 *
 * The rule this module exists to enforce: **a wallet balance is not revenue.**
 * Money sitting in the treasury, fees that are claimable but unclaimed, and money
 * a customer actually paid for a delivered service are three different things.
 * They are reported in separate fields. Customer revenue stays `null` until a
 * settlement can be attributed to a paid endpoint — an unattended balance must
 * never be presented as earnings.
 */

export type PriceSource = "coingecko" | "dexscreener" | "unavailable";

export interface TreasuryInput {
  /** ETH balance in wei, as a decimal string. */
  ethWei: string;
  /** USDC balance in 6-decimal base units, as a decimal string. */
  usdcUnits: string;
  /** ETH/USD at read time, or null when no price source answered. */
  ethPriceUsd: number | null;
  ethPriceSource: PriceSource;
}

export interface FeesInput {
  devioClaimable: string;
  devioUsd: number;
  wethClaimable: string;
  wethUsd: number;
  share: string;
}

export interface RevenueSplit {
  treasury: {
    ethBalance: string;
    /** null when no ETH price was available — never a fabricated fallback. */
    ethBalanceUsd: number | null;
    usdcBalance: string;
    usdcBalanceUsd: number;
    /** Sum of the components that could be priced; null if ETH is unpriced. */
    totalUsd: number | null;
  };
  /** Doppler fees earned but not yet claimed, valued at read time. */
  claimableFeesUsd: number;
  /**
   * Always null until a payment is attributable to a paid endpoint. Kept as an
   * explicit field so consumers must render "unavailable" rather than a balance.
   */
  customerRevenueUsd: null;
  customerRevenueStatus: "unavailable";
  /** USD the treasury + unclaimed fees are worth. Explicitly NOT revenue. */
  treasuryAndFeesUsd: number | null;
  priceSource: PriceSource;
}

// String literals: this repo's tsconfig targets below ES2016, so neither `0n`
// literals nor BigInt exponentiation type-check.
const WEI_PER_ETH = BigInt("1000000000000000000");
const USDC_UNITS = BigInt("1000000");

/** Wei → ETH string with 18 decimals, no float rounding. */
export function weiToEth(wei: string): string {
  const n = BigInt(wei || "0");
  const whole = n / WEI_PER_ETH;
  const frac = (n % WEI_PER_ETH).toString().padStart(18, "0");
  return `${whole}.${frac}`;
}

/** 6-decimal USDC base units → USDC string. */
export function unitsToUsdc(units: string): string {
  const n = BigInt(units || "0");
  const whole = n / USDC_UNITS;
  const frac = (n % USDC_UNITS).toString().padStart(6, "0");
  return `${whole}.${frac}`;
}

export function computeRevenue(treasury: TreasuryInput, fees: FeesInput | null): RevenueSplit {
  const ethBalance = weiToEth(treasury.ethWei);
  const usdcBalance = unitsToUsdc(treasury.usdcUnits);

  const usdcBalanceUsd = Number(usdcBalance);
  const priced = treasury.ethPriceUsd !== null && Number.isFinite(treasury.ethPriceUsd);
  const ethBalanceUsd = priced ? Number(ethBalance) * (treasury.ethPriceUsd as number) : null;
  const treasuryTotalUsd = ethBalanceUsd === null ? null : ethBalanceUsd + usdcBalanceUsd;

  const claimableFeesUsd = fees ? (fees.devioUsd || 0) + (fees.wethUsd || 0) : 0;

  return {
    treasury: {
      ethBalance,
      ethBalanceUsd,
      usdcBalance,
      usdcBalanceUsd,
      totalUsd: treasuryTotalUsd,
    },
    claimableFeesUsd,
    customerRevenueUsd: null,
    customerRevenueStatus: "unavailable",
    treasuryAndFeesUsd: treasuryTotalUsd === null ? null : treasuryTotalUsd + claimableFeesUsd,
    priceSource: priced ? treasury.ethPriceSource : "unavailable",
  };
}

/** Label for a CAIP-2 chain id, so a testnet challenge cannot be shown as mainnet. */
export function chainLabel(caip2: string): string {
  switch (caip2) {
    case "eip155:8453":
      return "Base mainnet";
    case "eip155:84532":
      return "Base Sepolia (testnet)";
    default:
      return caip2;
  }
}
