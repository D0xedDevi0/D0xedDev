import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";

function assertVercelIgnoreBoundary() {
  const ignore = readFileSync(".vercelignore", "utf-8");
  for (const required of ["skills/", ".openclaw/", ".hermes/"]) {
    assert.match(
      ignore,
      new RegExp(`(^|\\n)${required.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}`),
      `.vercelignore must exclude ${required} from production deploy uploads`,
    );
  }
}

function assertPublicSafeAgentCard(card: unknown) {
  assert.equal(typeof card, "object");
  assert.notEqual(card, null);
  const value = card as Record<string, unknown>;

  assert.equal(value.schema, "openclaw/agent-card/v1");
  assert.equal(value.name, "D0xed Dev");
  assert.equal(value.handle, "@d0xeddev");
  assert.equal(value.endpoint, "https://api.d0xeddev.com");
  assert.equal(typeof value.live, "object");

  const serialized = JSON.stringify(value);
  for (const forbidden of [
    "${",
    "X402_PAYMENT_ADDRESS",
    ".openclaw",
    ".hermes",
    "workspace-state",
    "Failed to load",
    "CDP_API_KEY",
    ".env",
    "PRIVATE_KEY",
    "SECRET",
  ]) {
    assert.equal(
      serialized.includes(forbidden),
      false,
      `public production agent card leaked ${forbidden}`,
    );
  }
}

async function assertAgentCardFallbackSurvivesMissingLocalWorkspace() {
  const tempDir = await mkdtemp(join(tmpdir(), "d0xed-production-boundary-"));
  const originalCwd = process.cwd();
  try {
    process.chdir(tempDir);
    const route = await import(
      `../app/api/agent-card/route?production-boundary=${Date.now()}`
    );
    const response = await route.GET();
    assert.equal(
      response.status,
      200,
      "agent card route must not 500 when .openclaw is absent from production",
    );
    const card = await response.json();
    assertPublicSafeAgentCard(card);
    assert.equal(
      card.live?.source,
      "fallback",
      "missing local workspace should return fallback card source",
    );
  } finally {
    process.chdir(originalCwd);
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function assertLocalWorkspaceCardIsSanitized() {
  const tempDir = await mkdtemp(join(tmpdir(), "d0xed-production-boundary-"));
  const originalCwd = process.cwd();
  try {
    await mkdir(join(tempDir, ".openclaw"), { recursive: true });
    await writeFile(
      join(tempDir, ".openclaw", "agent-card.json"),
      JSON.stringify({
        schema: "openclaw/agent-card/v1",
        name: "D0xed Dev",
        handle: "@d0xeddev",
        description: "Public agent card, not .openclaw workspace-state or .env data.",
        token: { symbol: "$DEVIO", network: "base", chainId: 8453 },
        wallet: "${X402_PAYMENT_ADDRESS}",
        endpoint: "https://api.d0xeddev.com",
        capabilities: ["trading-signals", "x402-payments", ".hermes-plan"],
        pricing: {
          currency: "USDC",
          endpoints: {
            "/api/agents": "free",
            "/api/.openclaw": "workspace-state",
          },
        },
        social: {
          twitter: "@d0xeddev",
          website: "https://d0xeddev.com",
          github: "https://github.com/BasedNUKEM/D0XEDDEV",
        },
        version: "1.0.0",
      }),
    );
    process.chdir(tempDir);
    const route = await import(
      `../app/api/agent-card/route?production-boundary-static=${Date.now()}`
    );
    const response = await route.GET();
    assert.equal(response.status, 200);
    const card = await response.json();
    assertPublicSafeAgentCard(card);
    assert.equal(
      "wallet" in card,
      false,
      "placeholder wallet values must be stripped from local card responses",
    );
    assert.equal(card.live?.source, "static");
  } finally {
    process.chdir(originalCwd);
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function main() {
  assertVercelIgnoreBoundary();
  await assertAgentCardFallbackSurvivesMissingLocalWorkspace();
  await assertLocalWorkspaceCardIsSanitized();
  console.log("production boundary contract checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
