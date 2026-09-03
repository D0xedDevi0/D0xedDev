/**
 * Trading Routes — Live DexScreener Signals + Stats + Positions + Kill-switch
 *
 * GET  /api/trading/stats       — free summary (registered before x402 payment middleware)
 * GET  /api/trading/positions    — x402-gated at 0.02 USDC
 * GET  /api/trading/signals      — x402-gated at 0.01 USDC (live DexScreener + file fallback)
 * GET  /api/trading/kill-switch — free status endpoint
 * POST /api/trading/kill-switch — activate/deactivate (admin-only, signature-gated)
 */

import { Router } from "express";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { readFile, writeFile } from "fs/promises";
import { ethers } from "ethers";
import { checkRateLimit } from "../middleware/rate-limit.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const router = Router();

// Cache for live signals to avoid hammering DexScreener
let signalCache = null;
let signalCacheTs = 0;
const SIGNAL_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// GET /api/trading/stats — free summary (registered before x402 payment middleware)
router.get("/trading/stats", async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: "error", message: "Too many requests." });
  }
  try {
    const positionsPath = resolve(
      __dirname,
      "../../skills/trading-engine/data/positions.json",
    );
    const raw = await readFile(positionsPath, "utf-8");
    const data = JSON.parse(raw);
    res.json({
      status: "success",
      data: {
        openPositionCount: (data.openPositions ?? []).length,
        stats: data.stats ?? { totalTrades: 0, winRate: 0, totalPnlEth: 0 },
      },
    });
  } catch {
    // Return zero stats if data file is not yet initialised
    res.json({
      status: "success",
      data: {
        openPositionCount: 0,
        stats: { totalTrades: 0, winRate: 0, totalPnlEth: 0 },
      },
    });
  }
});

// GET /api/trading/positions — x402-gated
router.get("/trading/positions", async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: "error", message: "Too many requests." });
  }
  try {
    const positionsPath = resolve(
      __dirname,
      "../../skills/trading-engine/data/positions.json",
    );
    const raw = await readFile(positionsPath, "utf-8");
    const data = JSON.parse(raw);
    res.json({
      status: "success",
      message: "📈 Payment verified! Trading positions unlocked.",
      data: {
        timestamp: new Date().toISOString(),
        openPositions: data.openPositions ?? [],
        closedPositions: data.closedPositions ?? [],
        stats: data.stats ?? {},
      },
    });
  } catch {
    res
      .status(500)
      .json({ status: "error", message: "Failed to read positions data." });
  }
});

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

// ─── Kill-switch helpers ──────────────────────────────────────────────────────

const KILL_SWITCH_PATH = resolve(
  __dirname,
  "../../skills/trading-engine/data/kill-switch.json",
);

function getTrustedAdminWallet() {
  return (process.env.TRUSTED_ADMIN_WALLET ?? "").toLowerCase();
}

/**
 * Verify that the request body contains a valid wallet signature from the
 * trusted admin wallet.
 * Expected body: { action, reason, message, signature }
 * where `message` is the plaintext that was signed client-side.
 *
 * @returns The recovered signer address if valid, or null if verification fails.
 */
function verifyAdminSignature(body) {
  try {
    const trustedAdminWallet = getTrustedAdminWallet();
    if (!trustedAdminWallet) return null;
    const { message, signature } = body;
    if (!message || !signature) return null;
    const recovered = ethers.verifyMessage(message, signature);
    return recovered.toLowerCase() === trustedAdminWallet ? recovered : null;
  } catch {
    return null;
  }
}

// GET /api/trading/kill-switch — free status endpoint
router.get("/trading/kill-switch", async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res
      .status(429)
      .json({ status: "error", message: "Too many requests." });
  }
  try {
    const raw = await readFile(KILL_SWITCH_PATH, "utf-8");
    const status = JSON.parse(raw);
    res.json({ status: "success", data: status });
  } catch {
    res.json({
      status: "success",
      data: { killed: false, reason: "", killedAt: "", killedBy: "" },
    });
  }
});

// POST /api/trading/kill-switch — activate or deactivate (admin-only, signature-gated)
router.post("/trading/kill-switch", async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res
      .status(429)
      .json({ status: "error", message: "Too many requests." });
  }

  const { action, reason } = req.body ?? {};

  if (!action || !["activate", "deactivate"].includes(action)) {
    return res.status(400).json({
      status: "error",
      message: 'Invalid action. Must be "activate" or "deactivate".',
    });
  }

  // Verify wallet signature from trusted admin — returns recovered address or null
  const signerAddress = verifyAdminSignature(req.body);
  if (!signerAddress) {
    return res.status(403).json({
      status: "error",
      message: "Forbidden: valid admin wallet signature required.",
    });
  }

  try {
    const { activateKillSwitch, deactivateKillSwitch, getKillSwitchStatus } =
      await import("../../skills/trading-engine/scripts/kill-switch.js");

    if (action === "activate") {
      const activationReason = reason ?? "Manual activation via API";
      // Use the already-recovered signer address as the killedBy audit field
      await activateKillSwitch(activationReason, signerAddress);
    } else {
      await deactivateKillSwitch();
    }

    const updatedStatus = await getKillSwitchStatus();
    res.json({ status: "success", data: updatedStatus });
  } catch (err) {
    res
      .status(500)
      .json({
        status: "error",
        message: "Failed to update kill-switch state.",
      });
  }
});

export default router;
