import assert from "node:assert/strict";
import {
  collectHelixaIntegrity,
  diffHelixaIntegrity,
  type HelixaFetch,
} from "../app/lib/helixa-integrity.js";

const wallet = "0x23129c0472172d75bed1e6dd061301796760ecd9";

function mockFetch(fixtures: Record<string, { status?: number; body: unknown; contentType?: string }>): HelixaFetch {
  return async (url) => {
    const fixture = fixtures[url];
    if (!fixture) throw new Error(`Unexpected URL: ${url}`);
    return new Response(
      typeof fixture.body === "string" ? fixture.body : JSON.stringify(fixture.body),
      {
        status: fixture.status ?? 200,
        headers: { "content-type": fixture.contentType ?? "application/json" },
      },
    );
  };
}

const urls = {
  profile: "https://api.helixa.xyz/api/v2/agent/5219",
  directory: "https://api.helixa.xyz/api/v2/agents?search=DEVIO&limit=1000",
  metadata: "https://api.helixa.xyz/api/v2/metadata/5219",
  report: "https://api.helixa.xyz/api/v2/agent/5219/report",
  aura: "https://api.helixa.xyz/api/v2/aura/5219.png",
};

async function main() {
  const fetcher = mockFetch({
    [urls.profile]: { body: { tokenId: 5219, name: "DEVIO", agentAddress: wallet, owner: wallet, verified: true, credScore: 53, points: 420, traitCount: 12, soulbound: false, framework: "hermes", socials: { github: "BasedNUKEM", x: "D0xedDevi0" } } },
    [urls.directory]: { body: { cached: true, cachedAt: "2026-07-13T23:08:55.583Z", agents: [{ tokenId: 5219, agentAddress: wallet, verified: false, credScore: 40, traitCount: 10 }] } },
    [urls.metadata]: { body: { name: "DEVIO", image: urls.aura, attributes: [{ trait_type: "Verified", value: "Yes" }] } },
    [urls.report]: { body: { error: "Report failed: USDC_ABI is not defined" } },
    [urls.aura]: { body: "PNG", contentType: "image/png" },
  });

  const snapshot = await collectHelixaIntegrity(fetcher, "2026-07-14T00:00:00.000Z");
  assert.equal(snapshot.identity.ownerMatches, true);
  assert.equal(snapshot.identity.wallet, wallet);
  assert.equal(snapshot.profile.credScore, 53);
  assert.equal(snapshot.directory.credScore, 40);
  assert.equal(snapshot.integrity.consistent, false);
  assert.deepEqual(snapshot.integrity.mismatches.sort(), ["credScore", "traitCount", "verified"]);
  assert.equal(snapshot.services.aura, "healthy");
  assert.equal(snapshot.services.report, "broken");
  assert.match(snapshot.services.reportDetail ?? "", /USDC_ABI/);
  assert.equal(JSON.stringify(snapshot).includes("private"), false);

  const same = diffHelixaIntegrity(snapshot, { ...snapshot, checkedAt: "2026-07-14T01:00:00.000Z" });
  assert.deepEqual(same, []);
  const changed = structuredClone(snapshot);
  changed.profile.credScore = 54;
  changed.services.report = "healthy";
  changed.services.reportDetail = null;
  assert.deepEqual(diffHelixaIntegrity(snapshot, changed), [
    "profile.credScore: 53 → 54",
    "services.report: broken → healthy",
    "services.reportDetail: Report failed: USDC_ABI is not defined → null",
  ]);

  const wrongOwner = await collectHelixaIntegrity(mockFetch({
    [urls.profile]: { body: { tokenId: 5219, name: "DEVIO", agentAddress: "0x0000000000000000000000000000000000000001", owner: "0x0000000000000000000000000000000000000001", verified: true, credScore: 53, points: 420, traitCount: 12 } },
    [urls.directory]: { body: { agents: [] } },
    [urls.metadata]: { body: {} },
    [urls.report]: { status: 500, body: { error: "failed" } },
    [urls.aura]: { status: 404, body: "missing", contentType: "text/plain" },
  }), "2026-07-14T00:00:00.000Z");
  assert.equal(wrongOwner.identity.ownerMatches, false);
  assert.equal(wrongOwner.services.aura, "broken");

  console.log("Helixa integrity tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
