import { describe, expect, it, vi } from "vitest";
import express from "express";
import supertest from "supertest";

vi.mock("../middleware/rate-limit.js", () => ({
  checkRateLimit: vi.fn().mockReturnValue(true),
}));

vi.mock("../lib/prisma.js", () => ({
  default: {
    agent: {
      count: vi.fn().mockResolvedValue(0),
    },
  },
}));

import openclawRoutes from "../routes/openclaw.js";

function buildApp() {
  const app = express();
  app.use("/api", openclawRoutes);
  return app;
}

describe("GET /api/agent-card", () => {
  it("returns a public fallback card when the local workspace card is absent", async () => {
    const response = await supertest(buildApp()).get("/api/agent-card");

    expect(response.status).toBe(200);
    expect(response.headers["x-agent-protocol"]).toBe("openclaw-v1");
    expect(response.body.schema).toBe("openclaw/agent-card/v1");
    expect(response.body.name).toBe("D0xed Dev");
    expect(response.body.handle).toBe("@D0xedDevi0");
    expect(response.body.endpoints.base_url).toBe("https://api.d0xeddev.com");
    expect(response.body.live.active_agents).toBe(0);
  });
});
