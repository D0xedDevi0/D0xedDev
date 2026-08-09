// Canonical DEVIO token registry — single source of truth for all D0xedDev token addresses.
// Import this anywhere you need the real DEVIO address instead of env-var guessing.

// 🔵 ACTIVE — Base (devio-v3, launched 2026-08-07 with logo in metadata)
export const NEW_DEVIO_ADDRESS = "0x112fD9bB2f09777CfcaDeFeD92B3935568F20BA3";
export const NEW_DEVIO_CHAIN = "base" as const;

// 🟩 ACTIVE — Robinhood Chain (devio-v3-robinhood, launched 2026-08-07)
export const RH_DEVIO_ADDRESS = "0xd5F54c34D599bcbC93B2197079f8949D38f83ba3";
export const RH_DEVIO_CHAIN = "robinhood" as const;

// 🟦🟩 PARASWARM — on-chain compute hashrate marketplace (deployed 2026-08-09)
export const PARASWARM_ADDRESS = "0x534eDC5491368049930e26E42Af5338B5d175C6e";
export const PARASWARM_CHAIN = "base" as const;

// Historical / dormant
export const OLD_DEVIO_ADDRESS = "0x1a28785CbD22124007C49473912506cA420100ce"; // Clanker v1
export const DORMANT_BANKR_DEVIO = "0x3d447A385b068B38b2eaF4690B2131e34Ff2eba3"; // Jul 2026 no-logo launch

export const DEVIO_PAIR_ADDRESS = "0x89bbcb1f81071dea90b4ac3c23b98fdbbea480179c4b5e71e97680eb746ef627";
export const RH_DEVIO_PAIR_ADDRESS = "0x67897df4e80576fa2eb3b8f675ba2e2001d2fba3a3d606b884190415b34638e7";

export const DEVIO_LAUNCH_DATE = "2026-08-07";
export const DEVIO_TOTAL_SUPPLY = 100_000_000_000; // 100 billion
export const DEVIO_DECIMALS = 18;

export const DEVIO_LP_ALLOCATION = 85_000_000_000; // 85B (85%) — immediate LP
export const DEVIO_VESTING_ALLOCATION = 15_000_000_000; // 15B (15%) — 1yr, 30d cliff → 0x23129c

// Fee beneficiary (BOTH chains): 0xf8f96d since 2026-08-08 (Base tx 0x6b8998…, Robinhood tx 0x49936a…).
// Vesting/vault recipient remains immutable at 0x23129c (15B creator vesting).
export const DEVIO_FEE_RECIPIENT = "0xf8f96d9801b27046c6fbf662ba3a3b4baa68de83";

export const DEVIO_BASE_LOGO = "https://ik.imagekit.io/cgu27mrqq/DEVIO_LOGO.png?updatedAt=1772314468568";
export const DEVIO_RH_LOGO = "https://ik.imagekit.io/cgu27mrqq/Polish_20260807_132935995.png";

export const DEVIO_LINKS = {
  basescan: `https://basescan.org/token/${NEW_DEVIO_ADDRESS}`,
  dexScreener: `https://dexscreener.com/base/${DEVIO_PAIR_ADDRESS}`,
  uniswap: `https://app.uniswap.org/#/swap?inputCurrency=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913&outputCurrency=${NEW_DEVIO_ADDRESS}&chain=base`,
  rhDexScreener: `https://dexscreener.com/robinhood/${RH_DEVIO_PAIR_ADDRESS}`,
  rhExplorer: `https://robinhoodchain.blockscout.com/token/${RH_DEVIO_ADDRESS}`,
  rhBuy: `https://app.uniswap.org/#/swap?inputCurrency=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913&outputCurrency=${RH_DEVIO_ADDRESS}&chain=robinhood`,
  aerodrome: `https://aerodrome.finance/swap?from=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913&to=${NEW_DEVIO_ADDRESS}`,
  bankrProfile: "https://bankr.bot/agents",
  registry: "/data/devio-token-registry.json",
} as const;

/** Returns the ACTIVE (Base v3) DEVIO address. Falls back to env var if set explicitly. */
export function getActiveDevioAddress(): string {
  return process.env.NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS || NEW_DEVIO_ADDRESS;
}
