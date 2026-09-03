import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import supertest from "supertest";

const state = vi.hoisted(() => ({
  allow: true,
  trustedAdminWallet: "0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e",
}));

vi.mock("../middleware/rate-limit.js", () => ({
  checkRateLimit: vi.fn(() => state.allow),
}));

vi.mock("fs/promises", () => ({
  readFile: vi.fn(),
}));

vi.mock("../../skills/trading-engine/scripts/kill-switch.js", () => ({
  activateKillSwitch: vi.fn(),
  deactivateKillSwitch: vi.fn(),
  getKillSwitchStatus: vi.fn(),
}));

vi.mock("ethers", () => ({
  ethers: {
    verifyMessage: vi.fn(() => state.trustedAdminWallet),
  },
}));

import { readFile } from "fs/promises";
import {
  activateKillSwitch,
  deactivateKillSwitch,
  getKillSwitchStatus,
} from "../../skills/trading-engine/scripts/kill-switch.js";
import tradingRoutes from "../routes/trading.js";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api", tradingRoutes);
  return app;
}

describe("trading routes", () => {
  beforeEach(() => {
    state.allow = true;
    process.env.TRUSTED_ADMIN_WALLET = state.trustedAdminWallet;
    vi.mocked(readFile).mockReset();
    vi.mocked(activateKillSwitch).mockReset();
    vi.mocked(deactivateKillSwitch).mockReset();
    vi.mocked(getKillSwitchStatus).mockReset();
  });

  it("GET /api/trading/stats returns parsed file data", async () => {
    vi.mocked(readFile).mockResolvedValueOnce(
      JSON.stringify({
        openPositions: [{ id: 1 }],
        stats: { totalTrades: 2, winRate: 0.5, totalPnlEth: 1.1 },
      }),
    );
    const res = await supertest(buildApp()).get("/api/trading/stats");
    expect(res.status).toBe(200);
    expect(res.body.data.openPositionCount).toBe(1);
  });

  it("GET /api/trading/stats returns fallback on read error", async () => {
    vi.mocked(readFile).mockRejectedValueOnce(new Error("missing"));
    const res = await supertest(buildApp()).get("/api/trading/stats");
    expect(res.status).toBe(200);
    expect(res.body.data.openPositionCount).toBe(0);
  });

  it("GET /api/trading/positions returns unlocked payload", async () => {
    vi.mocked(readFile).mockResolvedValueOnce(
      JSON.stringify({ openPositions: [], closedPositions: [], stats: {} }),
    );
    const res = await supertest(buildApp()).get("/api/trading/positions");
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/Payment verified/i);
  });

  it("GET /api/trading/signals returns last signals (static fallback when DexScreener is down)", async () => {
    // Force the live DexScreener fetch to fail so the route falls back to the
    // static signals-log.json file (which the test mocks below).
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("network down")),
    );
    vi.mocked(readFile).mockResolvedValueOnce(
      JSON.stringify({ signals: [{ id: 1 }, { id: 2 }] }),
    );
    const res = await supertest(buildApp()).get("/api/trading/signals");
    expect(res.status).toBe(200);
    expect(res.body.data.signals.length).toBe(2);
    vi.unstubAllGlobals();
  });

  it("GET /api/trading/kill-switch returns status from file", async () => {
    vi.mocked(readFile).mockResolvedValueOnce(
      JSON.stringify({ killed: true, reason: "test" }),
    );
    const res = await supertest(buildApp()).get("/api/trading/kill-switch");
    expect(res.status).toBe(200);
    expect(res.body.data.killed).toBe(true);
  });

  it("POST /api/trading/kill-switch validates action", async () => {
    const res = await supertest(buildApp())
      .post("/api/trading/kill-switch")
      .send({ action: "bad" });
    expect(res.status).toBe(400);
  });

  it("POST /api/trading/kill-switch activates and returns updated status", async () => {
    vi.mocked(getKillSwitchStatus).mockResolvedValueOnce({
      killed: true,
      reason: "Manual",
      killedBy: "0xabc",
    });
    const res = await supertest(buildApp())
      .post("/api/trading/kill-switch")
      .send({
        action: "activate",
        reason: "Manual",
        message: "m",
        signature: "0xsig",
      });

    expect(res.status).toBe(200);
    expect(activateKillSwitch).toHaveBeenCalled();
    expect(res.body.status).toBe("success");
  });

  it("POST /api/trading/kill-switch fails closed when TRUSTED_ADMIN_WALLET is missing", async () => {
    delete process.env.TRUSTED_ADMIN_WALLET;

    const res = await supertest(buildApp())
      .post("/api/trading/kill-switch")
      .send({
        action: "activate",
        reason: "Manual",
        message: "m",
        signature: "0xsig",
      });

    expect(res.status).toBe(403);
    expect(activateKillSwitch).not.toHaveBeenCalled();
  });

  it("returns 429 when rate limited", async () => {
    state.allow = false;
    const res = await supertest(buildApp()).get("/api/trading/stats");
    expect(res.status).toBe(429);
  });
});
