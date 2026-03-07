/**
 * Uniswap V3 Price Oracle
 * Reads live DEVIO/USDC price from a Uniswap V3 pool's slot0.
 * Used for dual-token pricing in x402 payments.
 *
 * Usage:
 *   const oracle = new UniswapV3Oracle(poolAddress, rpcUrl);
 *   const price = await oracle.getPriceInUSDC();
 */

import { ethers } from 'ethers';

const UNISWAP_V3_POOL_ABI = [
  'function slot0() public view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)',
  'function token0() public view returns (address)',
  'function token1() public view returns (address)',
];

export class UniswapV3Oracle {
  /** @type {string} */
  poolAddress;

  /** @type {ethers.JsonRpcProvider} */
  provider;

  /** @type {{ price: number; timestamp: number } | null} */
  cache = null;

  /** @type {number} */
  cacheExpiry = 60_000; // 1 minute

  /**
   * @param {string} poolAddress  Uniswap V3 pool contract address
   * @param {string} rpcUrl       JSON-RPC endpoint URL
   */
  constructor(poolAddress, rpcUrl) {
    this.poolAddress = poolAddress;
    this.provider = new ethers.JsonRpcProvider(rpcUrl);
  }

  /**
   * Get DEVIO price in USDC from the Uniswap V3 pool.
   * Caches the result for `cacheExpiry` ms to reduce RPC calls.
   * @returns {Promise<number>} Price of 1 DEVIO in USDC
   */
  async getPriceInUSDC() {
    const now = Date.now();

    if (this.cache && now - this.cache.timestamp < this.cacheExpiry) {
      return this.cache.price;
    }

    const pool = new ethers.Contract(this.poolAddress, UNISWAP_V3_POOL_ABI, this.provider);

    // Determine token ordering so we can orient the price correctly.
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
    const USDC_ADDRESS = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
    const decimalsAdjustment = 10 ** 12; // 10^(18-6)

    if (token0.toLowerCase() === USDC_ADDRESS.toLowerCase()) {
      // token0 = USDC, token1 = DEVIO → price_raw = DEVIO/USDC (raw) → invert and adjust decimals
      price = 1 / (price * decimalsAdjustment);
    } else {
      // token0 = DEVIO, token1 = USDC → price_raw = USDC/DEVIO (raw) → adjust decimals
      price = price / decimalsAdjustment;
    }

    this.cache = { price, timestamp: now };
    return price;
  }

  /** Clear the price cache (useful for testing). */
  clearCache() {
    this.cache = null;
  }
}
