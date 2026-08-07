// Canonical DEVIO token registry — single source of truth for all D0xedDev token addresses.
// Import this anywhere you need the real DEVIO address instead of env-var guessing.

export const NEW_DEVIO_ADDRESS = "0x3d447A385b068B38b2eaF4690B2131e34Ff2eba3";
export const OLD_DEVIO_ADDRESS = "0x1a28785CbD22124007C49473912506cA420100ce";

export const DEVIO_PAIR_ADDRESS = "0x59f925c8a3edb88c7b4c5909715b76a7bcb06b4b0a031afc254cb5d1d0a27a27";

export const DEVIO_LAUNCH_DATE = "2026-07-27";
export const DEVIO_TOTAL_SUPPLY = 100_000_000_000; // 100 billion
export const DEVIO_DECIMALS = 18;

export const DEVIO_LP_ALLOCATION = 85_000_000_000; // 85B (85%) — immediate LP
export const DEVIO_VESTING_ALLOCATION = 15_000_000_000; // 15B (15%) — 2yr, 30d cliff

export const DEVIO_BASE_LOGO = "https://ik.imagekit.io/cgu27mrqq/DEVIO_LOGO.png?updatedAt=1772314468568";

export const DEVIO_LINKS = {
  basescan: `https://basescan.org/token/${NEW_DEVIO_ADDRESS}`,
  dexScreener: `https://dexscreener.com/base/${DEVIO_PAIR_ADDRESS}`,
  uniswap: `https://app.uniswap.org/#/swap?inputCurrency=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913&outputCurrency=${NEW_DEVIO_ADDRESS}&chain=base`,
  aerodrome: `https://aerodrome.finance/swap?from=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913&to=${NEW_DEVIO_ADDRESS}`,
  bankrProfile: "https://bankr.bot/agents",
  registry: "/data/devio-token-registry.json",
} as const;

/** Returns the ACTIVE (new Bankr) DEVIO address. Falls back to env var if set explicitly. */
export function getActiveDevioAddress(): string {
  return process.env.NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS || NEW_DEVIO_ADDRESS;
}
