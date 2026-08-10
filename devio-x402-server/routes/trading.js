/**
 * Updated Trading Signals Route — Live DexScreener + File Fallback
 *
 * GET /api/trading/signals — x402-gated at 0.02 USDC
 * Fetches trending Base pairs from DexScreener API and computes signals.
 * Falls back to static signals-log.json when DexScreener is unavailable.
 */

import { Router } from "express";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { readFile, writeFile } from "fs/promises";
import { checkRateLimit } from "../middleware/rate-limit.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const router = Router();

// Cache for live signals to avoid hammering DexScreener
let signalCache = null;
let signalCacheTs = 0;
const SIGNAL_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Fetch live trading signals from DexScreener for trending Base pairs.
 */
async function fetchLiveSignals(chain = 'base', limit = 5) {
  const dexUrl = `https://api.dexscreener.com/token-boosts/top/v1?chain=${chain}`;
  const dexRes = await fetch(dexUrl, { signal: AbortSignal.timeout(10_000) });

  if (!dexRes.ok) {
    throw new Error(`DexScreener returned ${dexRes.status}`);
  }

  const pairs = await dexRes.json();
  if (!Array.isArray(pairs)) throw new Error('Unexpected DexScreener response format');

  const topN = pairs.slice(0, Math.min(limit, 20));

  return topN.map((pair) => {
    const volume24h = parseFloat(pair.volume?.h24 ?? '0') || 0;
    const liquidity = parseFloat(pair.liquidity?.usd ?? '0') || 0;
    const priceChange24h = pair.priceChange?.h24 != null ? parseFloat(pair.priceChange.h24) : 0;
    const txns = (pair.txns?.h24?.buys ?? 0) + (pair.txns?.h24?.sells ?? 0);
    const fdv = parseFloat(pair.fdv ?? '0') || 0;

    // Signal classification
    let signal, signalStrength;
    const liqRatio = liquidity > 0 ? volume24h / liquidity : 0;

    if (liqRatio > 2 && priceChange24h > 5) {
      signal = 'MOMENTUM_BUY';
      signalStrength = 0.8;
    } else if (liqRatio > 1 && priceChange24h > 0) {
      signal = 'ACCUMULATING';
      signalStrength = 0.6;
    } else if (priceChange24h < -10 && liqRatio > 1) {
      signal = 'DUMP_WARNING';
      signalStrength = 0.7;
    } else if (liquidity < 5000 && txns > 100) {
      signal = 'HIGH_RISK_MICROCAP';
      signalStrength = 0.5;
    } else if (liqRatio > 0.5) {
      signal = 'NEUTRAL_ACTIVE';
      signalStrength = 0.4;
    } else {
      signal = 'NEUTRAL';
      signalStrength = 0.3;
    }

    return {
      pair: `${pair.baseToken?.symbol ?? '?'}/${pair.quoteToken?.symbol ?? '?'}`,
      tokenAddress: pair.baseToken?.address ?? '',
      chain: pair.chainId ?? chain,
      priceUsd: parseFloat(pair.priceUsd ?? '0') || 0,
      priceChange24h,
      volume24h,
      liquidity,
      txns24h: txns,
      fdv,
      dexUrl: pair.url ?? '',
      signal,
      signalStrength,
    };
  });
}

// GET /api/trading/signals — x402-gated
router.get("/trading/signals", async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: "error", message: "Too many requests." });
  }

  // Try live DexScreener data first (with cache)
  if (signalCache && Date.now() - signalCacheTs < SIGNAL_CACHE_TTL) {
    return res.json({
      status: "success",
      message: "🔭 Payment verified! Live scanner signals unlocked.",
      data: {
        timestamp: new Date().toISOString(),
        source: 'DexScreener (cached)',
        signals: signalCache,
      },
    });
  }

  try {
    const chain = String(req.query.chain || 'base');
    const limit = Math.min(Number(req.query.limit || 10), 20);
    const liveSignals = await fetchLiveSignals(chain, limit);

    signalCache = liveSignals;
    signalCacheTs = Date.now();

    return res.json({
      status: "success",
      message: "🔭 Payment verified! Live scanner signals unlocked.",
      data: {
        timestamp: new Date().toISOString(),
        source: 'DexScreener (live)',
        signals: liveSignals,
      },
    });
  } catch (dexErr) {
    console.warn('DexScreener unavailable, falling back to static signals:', dexErr.message);

    // Fallback to static signals-log.json
    try {
      const signalsPath = resolve(
        __dirname,
        "../../skills/trading-engine/data/signals-log.json",
      );
      const raw = await readFile(signalsPath, "utf-8");
      const data = JSON.parse(raw);
      const signals = (data.signals ?? []).slice(-10);
      return res.json({
        status: "success",
        message: "🔭 Payment verified! Offline scanner signals (DexScreener unavailable).",
        data: {
          timestamp: new Date().toISOString(),
          source: 'static-fallback',
          signals,
        },
      });
    } catch {
      return res.status(503).json({
        status: "error",
        message: "Trading signals unavailable. DexScreener and static data are both offline.",
      });
    }
  }
});

export default router;
