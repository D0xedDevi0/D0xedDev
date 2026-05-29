import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const schema = readFileSync(
  new URL("../prisma/schema.prisma", import.meta.url),
  "utf8",
);
const migration = readFileSync(
  new URL(
    "../prisma/migrations/20260529232000_agent_wallet_unique_indexes/migration.sql",
    import.meta.url,
  ),
  "utf8",
);
const agentRoutes = readFileSync(
  new URL("../routes/agents.js", import.meta.url),
  "utf8",
);

describe("Agent wallet uniqueness and query indexes", () => {
  it("marks Agent.wallet unique in Prisma schema", () => {
    expect(schema).toMatch(/wallet\s+String\s+@unique/);
  });

  it("adds indexes for public agent filters and recency ordering", () => {
    expect(schema).toMatch(/@@index\(\[status, created_at\]/);
    expect(schema).toMatch(/@@index\(\[created_at\]/);
  });

  it("ships a safe migration for duplicate-wallet cleanup before uniqueness enforcement", () => {
    expect(migration).toMatch(/DELETE FROM "agents" newer/i);
    expect(migration).toMatch(
      /LOWER\(newer\."wallet"\) = LOWER\(older\."wallet"\)/i,
    );
    expect(migration).toMatch(/CREATE UNIQUE INDEX "agents_wallet_key"/i);
    expect(migration).toMatch(/CREATE INDEX "agents_status_created_at_idx"/i);
    expect(migration).toMatch(/CREATE INDEX "agents_created_at_idx"/i);
  });

  it("handles unique wallet conflicts as a 409 instead of a generic 500", () => {
    expect(agentRoutes).toMatch(/isUniqueWalletConflict/);
    expect(agentRoutes).toMatch(/status\(409\)/);
    expect(agentRoutes).toMatch(/wallet is already registered/i);
  });
});
