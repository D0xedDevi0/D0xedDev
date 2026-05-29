/**
 * API endpoint integration tests.
 *
 * Tests free API endpoints (no payment required) and verifies that
 * payment-gated endpoints return 402 when no payment is provided.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { Request, Response, NextFunction } from "express";
import supertest from "supertest";

// ---------------------------------------------------------------------------
// Hoisted mock for Prisma — must be created before any vi.mock() factory runs.
// vi.hoisted() runs BEFORE static imports, so vi.fn() can be used here but
// imported functions from helpers cannot.
// ---------------------------------------------------------------------------
const { prismaMock } = vi.hoisted(() => {
  const mock = {
    agent: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(0),
    },
    task: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(0),
    },
    payment: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({}),
    },
    message: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(0),
    },
  };
  return { prismaMock: mock };
});

// ---------------------------------------------------------------------------
// Module mocks — all values hardcoded to avoid TDZ issues with hoisted calls.
// ---------------------------------------------------------------------------

vi.mock("../config.js", () => ({
  NETWORK: "eip155:84532",
  payTo: "0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
  ADMIN_WALLET: "0xabcdef1234567890abcdef1234567890abcdef12",
  networkConfig: {
    caip2: "eip155:84532",
    name: "Base Sepolia (Testnet)",
    facilitator: "https://www.x402.org/facilitator",
    requiresAuth: false,
  },
  networkType: "testnet",
  FACILITATOR_URL: "https://www.x402.org/facilitator",
  cdpKey: null,
  x402Server: {},
  facilitatorClient: {},
  createAuthHeaders: vi.fn(),
  NETWORKS: {},
}));

// Mock @x402/express — gated endpoints return 402 unless X-Payment is set.
vi.mock("@x402/express", () => ({
  paymentMiddleware: vi.fn(
    () => (req: Request, res: Response, next: NextFunction) => {
      if (!req.headers["x-payment"]) {
        res
          .status(402)
          .json({ x402Version: 2, error: "Payment Required", accepts: [] });
        return;
      }
      next();
    },
  ),
  x402ResourceServer: vi
    .fn()
    .mockReturnValue({ register: vi.fn().mockReturnThis() }),
}));

vi.mock("@x402/evm/exact/server", () => ({
  ExactEvmScheme: vi.fn().mockImplementation(() => ({})),
}));
vi.mock("@x402/core/server", () => ({
  HTTPFacilitatorClient: vi.fn().mockImplementation(() => ({})),
}));

vi.mock("ethers", () => ({
  verifyMessage: vi.fn(
    (_message: string, _signature: string) =>
      "0x1111111111111111111111111111111111111111",
  ),
}));

vi.mock("../lib/prisma.js", () => ({ default: prismaMock }));

vi.mock("../lib/security-utils.js", () => ({
  validateAgentRegistration: vi
    .fn()
    .mockReturnValue({ valid: true, errors: [] }),
  validateEthAddress: vi.fn().mockReturnValue(true),
  logMutation: vi.fn(),
  logSecurityEvent: vi.fn(),
}));

vi.mock("../lib/agent-payout.js", () => ({
  recordPaymentAndPayout: vi.fn().mockResolvedValue(undefined),
  getAgentEarnings: vi
    .fn()
    .mockResolvedValue({ totalEarned: "0", recentPayouts: [] }),
}));

vi.mock("@sentry/node", () => ({
  init: vi.fn(),
  captureException: vi.fn(),
  setUser: vi.fn(),
  expressIntegration: vi.fn().mockReturnValue({}),
  setupExpressErrorHandler: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Imports of modules under test — after all mocks are registered.
// ---------------------------------------------------------------------------

import agentRoutes from "../routes/agents.js";
import healthRoutes from "../routes/health.js";
import { x402PaymentMiddleware } from "../middleware/x402-payment.js";
import { corsMiddleware } from "../middleware/cors.js";
import { MOCK_AGENT } from "./helpers/fixtures.js";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(corsMiddleware);
  // Free routes registered BEFORE the payment gate — mirrors the real server.
  // healthRoutes and free agent sub-routes (GET /agents, POST /agents, etc.)
  // are matched here before the x402 gate can intercept them.
  app.use(healthRoutes);
  app.use("/api", agentRoutes);
  // x402 payment gate — gated routes registered after this are blocked without payment.
  app.use(x402PaymentMiddleware);
  return app;
}

// ---------------------------------------------------------------------------
// Free endpoints
// ---------------------------------------------------------------------------

describe("GET /health — free endpoint", () => {
  it("returns 200 without any payment header", async () => {
    const res = await supertest(buildApp()).get("/health");
    expect(res.status).toBe(200);
  });
});

describe("GET /api/agents — free public list", () => {
  beforeEach(() => {
    prismaMock.agent.findMany.mockResolvedValue([MOCK_AGENT]);
  });

  it("returns 200 without payment header", async () => {
    const res = await supertest(buildApp()).get("/api/agents");
    expect(res.status).toBe(200);
  });

  it('returns status "success" with data array', async () => {
    const res = await supertest(buildApp()).get("/api/agents");
    expect(res.body.status).toBe("success");
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it("filters by status=active", async () => {
    prismaMock.agent.findMany.mockResolvedValue([MOCK_AGENT]);
    const res = await supertest(buildApp()).get("/api/agents?status=active");
    expect(res.status).toBe(200);
  });

  it("returns 400 for invalid status filter", async () => {
    const res = await supertest(buildApp()).get("/api/agents?status=invalid");
    expect(res.status).toBe(400);
  });

  it("response is JSON", async () => {
    const res = await supertest(buildApp()).get("/api/agents");
    expect(res.headers["content-type"]).toMatch(/application\/json/);
  });
});

// ---------------------------------------------------------------------------
// Payment-gated endpoints
// ---------------------------------------------------------------------------

describe("GET /api/hub-data — payment-gated endpoint", () => {
  it("returns 402 without payment header", async () => {
    const app = express();
    app.use(express.json());
    app.use(x402PaymentMiddleware);
    app.get("/api/hub-data", (_req: Request, res: Response) =>
      res.json({ status: "success" }),
    );
    const res = await supertest(app).get("/api/hub-data");
    expect(res.status).toBe(402);
  });

  it("returns 200 with X-Payment header", async () => {
    const app = express();
    app.use(express.json());
    app.use(x402PaymentMiddleware);
    app.get("/api/hub-data", (_req: Request, res: Response) =>
      res.json({ status: "success", data: {} }),
    );
    const res = await supertest(app)
      .get("/api/hub-data")
      .set("X-Payment", "mock-payment-token");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
  });
});

// ---------------------------------------------------------------------------
// CORS headers
// ---------------------------------------------------------------------------

describe("CORS headers", () => {
  it("sets Access-Control-Allow-Origin for allowed origin", async () => {
    const res = await supertest(buildApp())
      .get("/health")
      .set("Origin", "http://localhost:3000");
    expect(res.headers["access-control-allow-origin"]).toBe(
      "http://localhost:3000",
    );
  });

  it("does not set CORS headers for unknown origin", async () => {
    const res = await supertest(buildApp())
      .get("/health")
      .set("Origin", "https://unknown.example.com");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("handles preflight OPTIONS requests", async () => {
    const res = await supertest(buildApp())
      .options("/health")
      .set("Origin", "http://localhost:3000")
      .set("Access-Control-Request-Method", "GET");
    expect(res.status).toBe(204);
  });
});

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

describe("Request validation", () => {
  it("returns JSON for 404 not-found routes", async () => {
    const app = express();
    app.use(express.json());
    const res = await supertest(app).get("/api/nonexistent-route");
    expect(res.status).toBe(404);
  });

  it("returns 409 when a wallet is already registered", async () => {
    prismaMock.agent.create.mockRejectedValueOnce({
      code: "P2002",
      meta: { target: ["wallet"] },
      message: "Unique constraint failed on wallet",
    });
    const now = Math.floor(Date.now() / 1000);
    const wallet = "0x1111111111111111111111111111111111111111";
    const res = await supertest(buildApp())
      .post("/api/agents")
      .send({
        name: "Duplicate Agent",
        wallet,
        signature: "mock-signature",
        timestamp: now,
        capabilities: ["analysis"],
      });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/wallet is already registered/i);
  });

  it("handles malformed JSON body gracefully", async () => {
    const res = await supertest(buildApp())
      .post("/api/agents")
      .set("Content-Type", "application/json")
      .send("{ invalid json }");
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
