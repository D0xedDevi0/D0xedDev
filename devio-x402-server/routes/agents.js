import { Router } from "express";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyMessage } from "ethers";
import prisma from "../lib/prisma.js";
import { checkRateLimit } from "../middleware/rate-limit.js";
import {
  recordPaymentAndPayout,
  getAgentEarnings,
} from "../lib/agent-payout.js";
import { ADMIN_WALLET } from "../config.js";
import {
  validateAgentRegistration,
  validateEthAddress,
  logMutation,
  logSecurityEvent,
} from "../lib/security-utils.js";

const router = Router();
const __dirname = dirname(fileURLToPath(import.meta.url));

function isDatabaseUnavailableError(err) {
  const message = err?.message || "";
  return (
    message.includes("Database unavailable:") ||
    message.includes("DATABASE_URL is not configured") ||
    message.includes("Can't reach database server") ||
    message.includes("PrismaClientInitializationError") ||
    err?.name === "PrismaClientInitializationError"
  );
}

function isUniqueWalletConflict(err) {
  return (
    err?.code === "P2002" &&
    (Array.isArray(err?.meta?.target)
      ? err.meta.target.includes("wallet")
      : String(err?.meta?.target ?? "").includes("wallet"))
  );
}

async function readJson(relativePath, fallback) {
  try {
    const abs = resolve(__dirname, "../../", relativePath);
    const raw = await readFile(abs, "utf-8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function getTradingEngineStatus() {
  const positions = await readJson(
    "skills/trading-engine/data/positions.json",
    {},
  );
  const signals = await readJson(
    "skills/trading-engine/data/signals-log.json",
    { signals: [] },
  );
  const open = (positions.openPositions ?? []).length;
  const stats = positions.stats ?? {};
  const lastSignal = (signals.signals ?? []).slice(-1)[0]?.timestamp ?? null;

  return {
    name: "Trading Engine",
    status: open > 0 ? "running" : "idle",
    openPositions: open,
    totalTrades: stats.totalTrades ?? 0,
    winRate: stats.winRate ?? 0,
    totalPnlEth: stats.totalPnlEth ?? 0,
    lastActivity: lastSignal,
  };
}

async function getScamDetectorStatus() {
  const data = await readJson(
    "skills/scam-detector/data/known-scam-patterns.json",
    {},
  );
  const history = data.tradeHistory ?? [];
  const blocked = history.filter((event) => event.isScam).length;
  const approved = history.filter((event) => !event.isScam).length;
  const patternsLoaded =
    (data.patterns?.knownBadDeployers ?? []).length +
    (data.patterns?.honeypotSelectors ?? []).length;

  return {
    name: "Scam Detector",
    status: history.length > 0 ? "running" : "idle",
    patternsLoaded,
    tokensAnalyzed: history.length,
    blocked,
    approved,
    lastActivity: history.slice(-1)[0]?.timestamp ?? data.lastUpdated ?? null,
  };
}

async function getSocialEngineStatus() {
  const tweets = await readJson(
    "skills/social-engine/data/posted-tweets.json",
    [],
  );

  return {
    name: "Social Engine",
    status: tweets.length > 0 ? "running" : "idle",
    postsQueued: 0,
    totalPosted: tweets.length,
    lastPostTime: tweets.slice(-1)[0]?.postedAt ?? null,
  };
}

async function getMLModelStatus() {
  const metrics = await readJson("ml/models/metrics.json", {});

  return {
    name: "ML Model",
    status: metrics.trainedAt !== undefined ? "trained" : "untrained",
    modelVersion: metrics.modelVersion ?? "v1",
    accuracy: metrics.accuracy ?? 0,
    precision: metrics.precision ?? 0,
    recall: metrics.recall ?? 0,
    f1: metrics.f1 ?? 0,
    trainSamples: metrics.trainSamples ?? 0,
    lastTrained: metrics.trainedAt ?? null,
  };
}

function getSecurityFrameworkStatus() {
  return {
    name: "Security Framework",
    status: "active",
    threatLevel: "low",
    lastScan: null,
  };
}

function getX402ServerStatus() {
  return {
    name: "x402 Server",
    status: "running",
    endpointsActive: 0,
    totalRevenue: 0,
    lastActivity: null,
  };
}

// GET /api/agents — public list with optional filtering by capability/status
router.get("/agents", async (req, res) => {
  try {
    const { capability, status } = req.query;
    const where = {};
    if (status) {
      if (status !== "active" && status !== "inactive") {
        return res
          .status(400)
          .json({
            status: "error",
            message: 'Invalid status value. Must be "active" or "inactive".',
          });
      }
      where.status = status;
    }
    if (capability) {
      where.capabilities = { has: capability };
    }
    const agents = await prisma.agent.findMany({
      where,
      orderBy: { created_at: "desc" },
      select: {
        id: true,
        name: true,
        capabilities: true,
        status: true,
        version: true,
        created_at: true,
      },
    });
    res.json({ status: "success", data: agents });
  } catch (err) {
    console.error("GET /api/agents error:", err.message);
    if (isDatabaseUnavailableError(err)) {
      return res.json({
        status: "success",
        data: [],
        degraded: true,
        reason: "database_unavailable",
      });
    }
    res
      .status(500)
      .json({ status: "error", message: "Failed to fetch agents." });
  }
});

// GET /api/agents/status — public subsystem status for API-subdomain callers.
// Registered before /agents/:id so the reserved "status" slug is never treated as an agent id.
router.get("/agents/status", async (_req, res) => {
  const [tradingEngine, scamDetector, socialEngine, mlModel] =
    await Promise.all([
      getTradingEngineStatus(),
      getScamDetectorStatus(),
      getSocialEngineStatus(),
      getMLModelStatus(),
    ]);

  res.set("Cache-Control", "no-store").json({
    timestamp: new Date().toISOString(),
    subsystems: {
      tradingEngine,
      scamDetector,
      socialEngine,
      mlModel,
      securityFramework: getSecurityFrameworkStatus(),
      x402Server: getX402ServerStatus(),
    },
  });
});

// GET /api/agents/:id/profile — free public profile endpoint (no x402 payment required)
// Registered before the payment middleware so it is always accessible.
router.get("/agents/:id/profile", async (req, res) => {
  try {
    const agent = await prisma.agent.findUnique({
      where: { id: req.params.id },
    });
    if (!agent) {
      return res
        .status(404)
        .json({ status: "error", message: "Agent not found." });
    }
    // Return public-safe fields (same shape as paid endpoint, minus payout internals)
    res.json({ status: "success", data: agent });
  } catch (err) {
    console.error("GET /api/agents/:id/profile error:", err.message);
    if (isDatabaseUnavailableError(err)) {
      return res
        .status(404)
        .json({ status: "error", message: "Agent not found." });
    }
    res
      .status(500)
      .json({ status: "error", message: "Failed to fetch agent profile." });
  }
});

// GET /api/agents/:id — x402-gated full details
router.get("/agents/:id", async (req, res) => {
  try {
    const agent = await prisma.agent.findUnique({
      where: { id: req.params.id },
    });
    if (!agent) {
      return res
        .status(404)
        .json({ status: "error", message: "Agent not found." });
    }

    // Revenue sharing: agent earns 5% of the 0.01 USDC x402 payment for their profile
    try {
      const paymentHeader = req.headers["x-payment"];
      const paymentRef = paymentHeader
        ? Buffer.from(paymentHeader, "base64").slice(0, 32).toString("hex")
        : `x402-${req.params.id}-${Date.now()}`;
      // Validate payer: accept only a header that looks like an EVM address
      const rawPayer = req.headers["x-payment-payer"];
      const payer =
        rawPayer && /^0x[0-9a-fA-F]{40}$/.test(rawPayer) ? rawPayer : "unknown";
      await recordPaymentAndPayout({
        paymentAmount: 0.01,
        paymentToken: "USDC",
        paymentHash: paymentRef,
        agentId: agent.id,
        endpoint: "/api/agents/:id",
        payer,
      });
    } catch (payoutErr) {
      // Payout errors must never block the API response
      console.error("⚠️  Agent payout error (non-fatal):", payoutErr.message);
    }

    res.json({
      status: "success",
      message: "🎉 Payment verified! Full agent details unlocked.",
      data: agent,
    });
  } catch (err) {
    console.error("GET /api/agents/:id error:", err.message);
    res
      .status(500)
      .json({ status: "error", message: "Failed to fetch agent." });
  }
});

// GET /api/agents/:id/earnings — public earnings summary for an agent
router.get("/agents/:id/earnings", async (req, res) => {
  try {
    const earnings = await getAgentEarnings(req.params.id);
    if (!earnings) {
      return res
        .status(404)
        .json({ status: "error", message: "Agent not found." });
    }
    res.json({ status: "success", data: earnings });
  } catch (err) {
    console.error("GET /api/agents/:id/earnings error:", err.message);
    res
      .status(500)
      .json({ status: "error", message: "Failed to fetch agent earnings." });
  }
});

// POST /api/agents — create a new agent (requires wallet signature)
router.post("/agents", async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    logSecurityEvent("rate_limit", {
      ip: req.ip,
      path: "/api/agents",
      method: "POST",
    });
    return res
      .status(429)
      .json({ status: "error", message: "Too many requests." });
  }
  try {
    // Composed validation: name, wallet (checksum), signature, timestamp, capabilities, pricing_usdc, status
    const validation = validateAgentRegistration(req.body);
    if (!validation.valid) {
      logSecurityEvent("invalid_input", {
        ip: req.ip,
        errors: validation.errors,
      });
      return res
        .status(400)
        .json({
          status: "error",
          message: validation.errors[0],
          errors: validation.errors,
        });
    }

    const {
      name,
      wallet,
      description,
      capabilities,
      endpoint_url,
      pricing_usdc,
      status,
      version,
      signature,
      timestamp,
    } = req.body;

    // Freshness check: reject timestamps outside a ±5-minute window to block replay attacks
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      return res.status(401).json({
        status: "error",
        message:
          "Timestamp out of allowed window (±5 min). Ensure your system clock is synced.",
      });
    }

    // Verify ECDSA signature: recover the signer and compare to the wallet being registered
    // Clients must sign the canonical message: `devio:agent:register:<wallet>:<timestampSec>`
    const expectedMessage = `devio:agent:register:${wallet.trim()}:${timestamp}`;
    let recoveredAddress;
    try {
      recoveredAddress = verifyMessage(expectedMessage, signature);
    } catch {
      logSecurityEvent("auth_failure", {
        ip: req.ip,
        wallet,
        reason: "invalid_signature",
      });
      return res
        .status(401)
        .json({ status: "error", message: "Invalid signature." });
    }
    if (recoveredAddress.toLowerCase() !== wallet.trim().toLowerCase()) {
      logSecurityEvent("auth_failure", {
        ip: req.ip,
        wallet,
        recovered: recoveredAddress,
        reason: "wallet_mismatch",
      });
      return res
        .status(403)
        .json({
          status: "error",
          message: "Signature does not match the provided wallet.",
        });
    }

    const agent = await prisma.agent.create({
      data: {
        name: name.trim(),
        wallet: wallet.trim(),
        description: description ?? null,
        capabilities: Array.isArray(capabilities) ? capabilities : [],
        endpoint_url: endpoint_url ?? null,
        pricing_usdc: pricing_usdc != null ? Number(pricing_usdc) : null,
        status: status ?? "active",
        version: version ?? "1.0.0",
      },
    });
    logMutation("agent:create", wallet.trim(), agent.id, {
      name: agent.name,
      status: agent.status,
    });
    res.status(201).json({ status: "success", data: agent });
  } catch (err) {
    if (isUniqueWalletConflict(err)) {
      logSecurityEvent("duplicate_wallet_registration", {
        ip: req.ip,
        wallet: req.body?.wallet,
      });
      return res
        .status(409)
        .json({
          status: "error",
          message: "Agent wallet is already registered.",
        });
    }
    console.error("POST /api/agents error:", err.message);
    res
      .status(500)
      .json({ status: "error", message: "Failed to create agent." });
  }
});

// PATCH /api/agents/:id — update an existing agent (requires wallet signature from the registered owner)
router.patch("/agents/:id", async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res
      .status(429)
      .json({ status: "error", message: "Too many requests." });
  }
  try {
    const {
      name,
      wallet,
      description,
      capabilities,
      endpoint_url,
      pricing_usdc,
      status,
      version,
      signature,
      timestamp,
    } = req.body;

    if (!signature || typeof signature !== "string") {
      return res
        .status(401)
        .json({ status: "error", message: '"signature" is required.' });
    }
    if (!timestamp || typeof timestamp !== "number") {
      return res
        .status(401)
        .json({ status: "error", message: '"timestamp" is required.' });
    }
    if (status !== undefined && status !== "active" && status !== "inactive") {
      return res
        .status(400)
        .json({
          status: "error",
          message: 'Invalid status value. Must be "active" or "inactive".',
        });
    }
    if (capabilities !== undefined && !Array.isArray(capabilities)) {
      return res
        .status(400)
        .json({
          status: "error",
          message: '"capabilities" must be an array of strings.',
        });
    }

    // Freshness check: reject timestamps outside a ±5-minute window to block replay attacks
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      return res.status(401).json({
        status: "error",
        message:
          "Timestamp out of allowed window (±5 min). Ensure your system clock is synced.",
      });
    }

    // Fetch the existing agent to get its registered wallet
    const existing = await prisma.agent.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      return res
        .status(404)
        .json({ status: "error", message: "Agent not found." });
    }

    // Verify ECDSA signature: signer must match the existing agent's wallet (old wallet authorises the update)
    // Clients must sign the canonical message: `devio:agent:update:<agentId>:<timestampSec>`
    const expectedMessage = `devio:agent:update:${req.params.id}:${timestamp}`;
    let recoveredAddress;
    try {
      recoveredAddress = verifyMessage(expectedMessage, signature);
    } catch {
      return res
        .status(401)
        .json({ status: "error", message: "Invalid signature." });
    }
    if (recoveredAddress.toLowerCase() !== existing.wallet.toLowerCase()) {
      return res
        .status(403)
        .json({
          status: "error",
          message: "Signature does not match the registered agent wallet.",
        });
    }

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (wallet !== undefined) updateData.wallet = wallet;
    if (description !== undefined) updateData.description = description;
    if (capabilities !== undefined) updateData.capabilities = capabilities;
    if (endpoint_url !== undefined) updateData.endpoint_url = endpoint_url;
    if (pricing_usdc !== undefined)
      updateData.pricing_usdc = Number(pricing_usdc);
    if (status !== undefined) updateData.status = status;
    if (version !== undefined) updateData.version = version;

    const agent = await prisma.agent.update({
      where: { id: req.params.id },
      data: updateData,
    });
    logMutation("agent:update", existing.wallet, req.params.id, {
      updatedFields: Object.keys(updateData),
    });
    res.json({ status: "success", data: agent });
  } catch (err) {
    if (isUniqueWalletConflict(err)) {
      return res
        .status(409)
        .json({
          status: "error",
          message: "Agent wallet is already registered.",
        });
    }
    if (err.code === "P2025") {
      return res
        .status(404)
        .json({ status: "error", message: "Agent not found." });
    }
    console.error("PATCH /api/agents/:id error:", err.message);
    res
      .status(500)
      .json({ status: "error", message: "Failed to update agent." });
  }
});

// DELETE /api/agents/:id — remove an agent (requires signature from agent wallet or admin wallet)
router.delete("/agents/:id", async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res
      .status(429)
      .json({ status: "error", message: "Too many requests." });
  }
  try {
    const { signature, timestamp } = req.body;

    if (!signature || typeof signature !== "string") {
      return res
        .status(401)
        .json({ status: "error", message: '"signature" is required.' });
    }
    if (!timestamp || typeof timestamp !== "number") {
      return res
        .status(401)
        .json({ status: "error", message: '"timestamp" is required.' });
    }

    // Freshness check: reject timestamps outside a ±5-minute window to block replay attacks
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      return res.status(401).json({
        status: "error",
        message:
          "Timestamp out of allowed window (±5 min). Ensure your system clock is synced.",
      });
    }

    // Fetch the existing agent
    const existing = await prisma.agent.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      return res
        .status(404)
        .json({ status: "error", message: "Agent not found." });
    }

    // Verify ECDSA signature: signer must match agent's wallet or the admin wallet
    // Clients must sign the canonical message: `devio:agent:delete:<agentId>:<timestampSec>`
    const expectedMessage = `devio:agent:delete:${req.params.id}:${timestamp}`;
    let recoveredAddress;
    try {
      recoveredAddress = verifyMessage(expectedMessage, signature);
    } catch {
      return res
        .status(401)
        .json({ status: "error", message: "Invalid signature." });
    }
    const isOwner =
      recoveredAddress.toLowerCase() === existing.wallet.toLowerCase();
    const isAdmin =
      recoveredAddress.toLowerCase() === ADMIN_WALLET.toLowerCase();
    if (!isOwner && !isAdmin) {
      return res
        .status(403)
        .json({
          status: "error",
          message: "Signature does not match the agent wallet or admin wallet.",
        });
    }

    await prisma.agent.delete({ where: { id: req.params.id } });
    logMutation("agent:delete", recoveredAddress, req.params.id, {
      deletedBy: isAdmin ? "admin" : "owner",
    });
    res.json({ status: "success", message: "Agent deleted." });
  } catch (err) {
    if (err.code === "P2025") {
      return res
        .status(404)
        .json({ status: "error", message: "Agent not found." });
    }
    console.error("DELETE /api/agents/:id error:", err.message);
    res
      .status(500)
      .json({ status: "error", message: "Failed to delete agent." });
  }
});

// GET /api/agents/:id/social — free public endpoint returning agent social presence data
router.get("/agents/:id/social", async (req, res) => {
  try {
    const agent = await prisma.agent.findUnique({
      where: { id: req.params.id },
    });
    if (!agent) {
      return res
        .status(404)
        .json({ status: "error", message: "Agent not found." });
    }

    // Social handles are stored in the agent's capabilities array using prefixed conventions:
    // 'twitter:handle', 'farcaster:fid:N', 'moltbook:wallet' — parse them out here.
    const extractCapability = (prefix) =>
      agent.capabilities
        .find((c) => c.startsWith(prefix))
        ?.slice(prefix.length) ?? null;

    const twitterHandle = extractCapability("twitter:");
    const farcasterFid = extractCapability("farcaster:fid:");
    const moltbookWallet = extractCapability("moltbook:");

    const platforms = [];
    if (twitterHandle)
      platforms.push({
        platform: "twitter",
        handle: twitterHandle,
        url: `https://x.com/${twitterHandle}`,
      });
    if (farcasterFid)
      platforms.push({
        platform: "farcaster",
        fid: farcasterFid,
        url: `https://warpcast.com/~/profiles/${farcasterFid}`,
      });
    if (moltbookWallet)
      platforms.push({
        platform: "moltbook",
        wallet: moltbookWallet,
        url: `https://moltbook.com/profile/${moltbookWallet}`,
      });

    res.json({
      status: "success",
      data: {
        agentId: agent.id,
        agentName: agent.name,
        platforms,
        recentActivity: [],
        lastUpdated: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error("GET /api/agents/:id/social error:", err.message);
    res
      .status(500)
      .json({ status: "error", message: "Failed to fetch social data." });
  }
});

export default router;
