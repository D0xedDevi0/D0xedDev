/**
 * Token Pricing Oracle
 * Fetches current $DEVIO price from Uniswap V3
 * Calculates dual-token pricing for x402 endpoints
 */

import { JsonRpcProvider, Contract } from 'ethers';

const UNISWAP_V3_POOL_ADDRESS = process.env.UNISWAP_V3_POOL_ADDRESS;
const USDC_ADDRESS = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'; // USDC on Base Mainnet
const DECIMALS_ADJUSTMENT = 10 ** 12; // 10^(18-6): DEVIO has 18 decimals, USDC has 6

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
 * Get current $DEVIO price in USD from Uniswap V3 pool.
 * Falls back to CoinGecko API, then to a hardcoded launch price.
 * @returns {Promise<number>} Price in USD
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
      console.warn('⚠️ Uniswap price fetch failed, trying CoinGecko fallback...', err.message);
    }
  }

  // Method 2: CoinGecko API (public, free)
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
    console.error('❌ CoinGecko fetch failed, using hardcoded fallback:', err.message);
  }

  // Fallback to initial launch price
  return 0.0004;
}

/**
 * Calculate the $DEVIO amount equivalent to a given USDC amount.
 * @param {number} usdcAmount - Price in USDC (e.g. 0.02)
 * @returns {Promise<number>} Equivalent amount in $DEVIO tokens
 */
export async function calculateDEVIOAmount(usdcAmount) {
  const devioPrice = await getDEVIOPrice();
  return usdcAmount / devioPrice;
}

/**
 * Build a human-readable price display string.
 * @param {number} usdcAmount
 * @returns {Promise<string>}
 */
export async function getPriceDisplay(usdcAmount) {
  const devioPrice = await getDEVIOPrice();
  const devioAmount = usdcAmount / devioPrice;
  return `${usdcAmount} USDC or ${devioAmount.toFixed(0)} $DEVIO (@ $${devioPrice.toFixed(6)})`;
}
