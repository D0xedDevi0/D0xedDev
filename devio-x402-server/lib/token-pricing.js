/**
 * Token Pricing Oracle
 * Fetches current $DEVIO price from Uniswap V3
 * Calculates dual-token pricing for x402 endpoints
 */

import { JsonRpcProvider, Contract } from 'ethers';

const UNISWAP_V3_POOL_ADDRESS = process.env.UNISWAP_V3_POOL_ADDRESS;

// Cache price (update every 1 hour)
let cachedPrice = null;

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
      const provider = new JsonRpcProvider(process.env.BASE_RPC_URL);
      const pool = new Contract(
        UNISWAP_V3_POOL_ADDRESS,
        ['function slot0() public view returns (uint160 sqrtPriceX96, int24, uint16, uint16, uint16, uint8, bool)'],
        provider,
      );

      const [sqrtPriceX96] = await pool.slot0();
      // sqrtPriceX96 encodes sqrt(price) * 2^96; price = (sqrtPriceX96 / 2^96)^2
      const price = (Number(sqrtPriceX96) / 2 ** 96) ** 2;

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
