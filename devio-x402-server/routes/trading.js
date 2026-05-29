import { Router } from "express";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { readFile } from "fs/promises";
import { ethers } from "ethers";
import { checkRateLimit } from "../middleware/rate-limit.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const router = Router();

// GET /api/trading/stats — free summary (registered before x402 payment middleware)
router.get("/trading/stats", async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res
      .status(429)
      .json({ status: "error", message: "Too many requests." });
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
    return res
      .status(429)
      .json({ status: "error", message: "Too many requests." });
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

// GET /api/trading/signals — x402-gated
router.get("/trading/signals", async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res
      .status(429)
      .json({ status: "error", message: "Too many requests." });
  }
  try {
    const signalsPath = resolve(
      __dirname,
      "../../skills/trading-engine/data/signals-log.json",
    );
    const raw = await readFile(signalsPath, "utf-8");
    const data = JSON.parse(raw);
    const signals = (data.signals ?? []).slice(-10);
    res.json({
      status: "success",
      message: "🔭 Payment verified! Recent scanner signals unlocked.",
      data: {
        timestamp: new Date().toISOString(),
        signals,
      },
    });
  } catch {
    res
      .status(500)
      .json({ status: "error", message: "Failed to read signals data." });
  }
});

export default router;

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
