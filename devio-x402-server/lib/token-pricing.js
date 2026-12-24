/**
 * Token Pricing Oracle
 * Fetches current $DEVIO price from Uniswap V3
 * Calculates dual-token pricing for x402 endpoints
 */

import { JsonRpcProvider, Contract } from 'ethers';

const UNISWAP_V3_POOL_ADDRESS = process.env.UNISWAP_V3_POOL_ADDRESS;
const USDC_ADDRESS = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'; // USDC on Base Mainnet
const DEVIO_ADDRESS =
  process.env.DEVIO_TOKEN_ADDRESS || '0x112fd9bb2f09777cfcadefed92b3935568f20ba3';
const DECIMALS_ADJUSTMENT = 10 ** 12; // 10^(18-6): DEVIO has 18 decimals, USDC has 6
const GECKOTERMINAL_POOLS_URL = `https://api.geckoterminal.com/api/v2/networks/base/tokens/${DEVIO_ADDRESS.toLowerCase()}/pools?page=1`;

// Cache price (update every 1 hour)
let cachedPrice = null;

/**
 * Read the live DEVIO price (in USD/USDC) directly from the Uniswap V3 pool.
 * Implements the UniswapV3Oracle pattern from uniswap-oracle.ts.
 * @param {string} poolAddress
 * @param {string} rpcUrl
 * @returns {Promise<number>} Price of 1 DEVIO in USDC
 */
async function readPriceFromPool(poolAddress, rpcUrl) {
  const provider = new JsonRpcProvider(rpcUrl);
  const pool = new Contract(
    poolAddress,
    [
      'function slot0() public view returns (uint160 sqrtPriceX96, int24, uint16, uint16, uint16, uint8, bool)',
      'function token0() public view returns (address)',
    ],
    provider,
  );

  const [token0, sqrtData] = await Promise.all([pool.token0(), pool.slot0()]);
  const sqrtPriceX96 = sqrtData[0];

  // sqrtPriceX96 = sqrt(price_raw) * 2^96, where price_raw = token1/token0 in raw amounts.
  // Use BigInt arithmetic to preserve precision (sqrtPriceX96 can exceed Number.MAX_SAFE_INTEGER).
  // price_raw = (sqrtPriceX96)^2 / 2^192
  const PRECISION = 10n ** 18n; // fixed-point scale for intermediate BigInt arithmetic
  const sqrtBig = BigInt(sqrtPriceX96);
  const priceRawScaled = (sqrtBig * sqrtBig * PRECISION) >> 192n; // price_raw * PRECISION
  let price = Number(priceRawScaled) / Number(PRECISION);

  // Uniswap V3 slot0 encodes token1/token0 (in raw token units).
  // DEVIO has 18 decimals, USDC has 6 → adjust by 10^(18-6) = 10^12 to get USDC-per-DEVIO.
  if (token0.toLowerCase() === USDC_ADDRESS.toLowerCase()) {
    // token0 = USDC, token1 = DEVIO → price_raw = DEVIO/USDC (raw) → invert and adjust decimals
    price = 1 / (price * DECIMALS_ADJUSTMENT);
  } else {
    // token0 = DEVIO, token1 = USDC → price_raw = USDC/DEVIO (raw) → adjust decimals
    price = price / DECIMALS_ADJUSTMENT;
  }

  return price;
}

/**
 * Read the live DEVIO/USD price from GeckoTerminal pool data.
 * DEVIO's only live market is Bankr's internal Uniswap-v4 DEVIO/WETH pool
 * (bytes32 pool id — invisible to v3/Aerodrome factory scans); GeckoTerminal
 * tracks it. Picks the price field matching DEVIO whether it is base or quote.
 * @returns {Promise<number|null>} Price in USD, or null when no pool reports one
 */
async function readPriceFromGeckoTerminal() {
  const response = await fetch(GECKOTERMINAL_POOLS_URL, {
    signal: AbortSignal.timeout(8_000),
    headers: { accept: 'application/json' },
  });
  if (!response.ok) return null;
  const data = await response.json();
  for (const pool of data?.data ?? []) {
    const attrs = pool.attributes ?? {};
    const baseIsDevio =
      pool.relationships?.base_token?.data?.id?.toLowerCase() ===
      `base_${DEVIO_ADDRESS.toLowerCase()}`;
    const raw = baseIsDevio ? attrs.base_token_price_usd : attrs.quote_token_price_usd;
    const price = Number(raw);
    if (Number.isFinite(price) && price > 0) return price;
  }
  return null;
}

/**
 * Get current $DEVIO price in USD.
 * Sources in order: env Uniswap V3 pool (on-chain), GeckoTerminal (live Bankr
 * v4 pool), CoinGecko (unlisted as of Dec 2026; kept in case that changes).
 * Returns null when no live market is found — never fabricates a price. The
 * legacy hardcoded $0.0004 launch fallback drifted ~3,900x above the real
 * market and silently underpriced every DEVIO-denominated calculation.
 * @returns {Promise<number|null>} Price in USD, or null when unavailable
 */
export async function getDEVIOPrice() {
  const now = Date.now();

  // Return cached price if fresh (< 1 hour)
  if (cachedPrice && now - cachedPrice.timestamp < 3_600_000) {
    return cachedPrice.devio_usd;
  }

  // Method 1: Read from Uniswap V3 pool directly
  if (UNISWAP_V3_POOL_ADDRESS && process.env.BASE_RPC_URL) {
    try {
      const price = await readPriceFromPool(UNISWAP_V3_POOL_ADDRESS, process.env.BASE_RPC_URL);
      cachedPrice = { devio_usd: price, timestamp: now };
      return price;
    } catch (err) {
      console.warn('⚠️ Uniswap price fetch failed, trying GeckoTerminal fallback...', err.message);
    }
  }

  // Method 2: GeckoTerminal (tracks the Bankr v4 DEVIO/WETH pool — the only live market)
  try {
    const price = await readPriceFromGeckoTerminal();
    if (price) {
      cachedPrice = { devio_usd: price, timestamp: now };
      return price;
    }
    console.warn('⚠️ GeckoTerminal reported no pool price for DEVIO');
  } catch (err) {
    console.error('❌ GeckoTerminal fetch failed:', err.message);
  }

  // Method 3: CoinGecko API (public, free)
  try {
    const response = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=devio&vs_currencies=usd',
      { signal: AbortSignal.timeout(5_000) },
    );
    if (response.ok) {
      const data = await response.json();
      const price = data?.devio?.usd;
      if (typeof price === 'number' && price > 0) {
        cachedPrice = { devio_usd: price, timestamp: now };
        return price;
      }
    }
  } catch (err) {
    console.error('❌ CoinGecko fetch failed:', err.message);
  }

  // No live market found — fail honestly instead of inventing a number.
  console.warn('⚠️ DEVIO price unavailable from all sources; returning null');
  return null;
}

/**
 * Calculate the $DEVIO amount equivalent to a given USDC amount.
 * @param {number} usdcAmount - Price in USDC (e.g. 0.02)
 * @returns {Promise<number|null>} Equivalent amount in $DEVIO tokens, or null
 *   when no live price exists (callers must fail closed — never guess).
 */
export async function calculateDEVIOAmount(usdcAmount) {
  const devioPrice = await getDEVIOPrice();
  if (devioPrice === null) return null;
  return usdcAmount / devioPrice;
}

/** Format a USD price without losing sub-cent precision. */
function formatUsd(price) {
  return price < 1e-4 ? price.toExponential(4) : price.toFixed(6);
}

/**
 * Build a human-readable price display string.
 * @param {number} usdcAmount
 * @returns {Promise<string>}
 */
export async function getPriceDisplay(usdcAmount) {
  const devioPrice = await getDEVIOPrice();
  if (devioPrice === null) return `${usdcAmount} USDC (DEVIO price unavailable)`;
  const devioAmount = usdcAmount / devioPrice;
  return `${usdcAmount} USDC or ${devioAmount.toFixed(0)} $DEVIO (@ $${formatUsd(devioPrice)})`;
}
