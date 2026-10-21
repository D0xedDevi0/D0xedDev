import { NextResponse } from "next/server";

/**
 * AI Catalog (Agentic Resource Discovery) for d0xeddev.com.
 *
 * A static, artifact-agnostic envelope served at /.well-known/ai-catalog.json so
 * registries and agents can discover what this origin actually offers.
 *
 * Discipline: every entry must be reachable in production at the moment it is
 * published. `description` states what is verifiably true — no capability is
 * advertised here that a live request cannot confirm. Add an entry only after
 * fetching its `url` successfully.
 */
const TRUST_MANIFEST = {
  identity: {
    legalName: "D0xedDev",
    domain: "d0xeddev.com",
    sameAs: ["https://x.com/D0xedDevi0", "https://github.com/D0xedDevi0"],
  },
  attestations: [
    {
      type: "domain-control",
      evidence: "https://www.d0xeddev.com/.well-known/security.txt",
    },
  ],
};

const AI_CATALOG = {
  specVersion: "1.0",
  host: {
    displayName: "D0xedDev",
    identifier: "https://d0xeddev.com",
    documentationUrl: "https://www.d0xeddev.com/developers",
  },
  entries: [
    {
      identifier: "urn:air:d0xeddev.com:agent:a2a",
      trustManifest: TRUST_MANIFEST,
      displayName: "D0xedDev A2A endpoint",
      type: "application/a2a-agent-card+json",
      url: "https://www.d0xeddev.com/a2a",
      description:
        "Agent-to-agent endpoint for the D0xedDev agent (ERC-8004 agent #58184 on Base). Returns the agent descriptor as JSON over HTTPS; no key or payment required.",
      tags: ["a2a", "agent-card", "base", "erc-8004"],
      authentication: { type: "none" },
      status: "active",
      catalogEntryVersion: "1.0.0",
    },
    {
      identifier: "urn:air:d0xeddev.com:agent:card",
      trustManifest: TRUST_MANIFEST,
      displayName: "D0xedDev agent card",
      type: "application/json",
      url: "https://www.d0xeddev.com/.well-known/agent.json",
      description:
        "Agent descriptor for D0xedDev: capabilities, ERC-8004 identity (agent #58184, registry 0x8004A169FB4a3325136EB29fA0ceB6D2e539a432 on Base) and the x402 payment configuration.",
      tags: ["agent-card", "oasf", "identity"],
      authentication: { type: "none" },
      status: "active",
      catalogEntryVersion: "1.0.0",
    },
    {
      identifier: "urn:air:d0xeddev.com:identity:erc8004",
      trustManifest: TRUST_MANIFEST,
      displayName: "D0xedDev ERC-8004 identity record",
      type: "application/json",
      url: "https://www.d0xeddev.com/erc8004.json",
      description:
        "On-chain agent identity record: agent id, registry contract, registration transaction and block, social handles and declared skills. Registered on Base mainnet.",
      tags: ["erc-8004", "identity", "onchain"],
      authentication: { type: "none" },
      status: "active",
      catalogEntryVersion: "1.0.0",
    },
    {
      identifier: "urn:air:d0xeddev.com:knowledge:llms",
      trustManifest: TRUST_MANIFEST,
      displayName: "D0xedDev agent index",
      type: "text/plain",
      url: "https://www.d0xeddev.com/llms.txt",
      description:
        "Concise index of d0xeddev.com written for language models: page map, public JSON API surface, and which endpoints are priced over x402. Public content is free to read, ground on and cite.",
      tags: ["llms-txt", "knowledge", "index"],
      authentication: { type: "none" },
      status: "active",
      catalogEntryVersion: "1.0.0",
    },
    {
      identifier: "urn:air:d0xeddev.com:api:public",
      trustManifest: TRUST_MANIFEST,
      displayName: "D0xedDev public API",
      type: "text/html",
      url: "https://www.d0xeddev.com/developers",
      description:
        "Developer entry point for the D0xedDev HTTP API: agent directory, hub telemetry, staking and governance stats, token metrics and the NEURAL_MESH memory surface. Public read endpoints need no key and no payment.",
      tags: ["http-api", "json", "base"],
      authentication: { type: "none" },
      status: "active",
      catalogEntryVersion: "1.0.0",
    },
    {
      identifier: "urn:air:d0xeddev.com:api:x402-premium",
      trustManifest: TRUST_MANIFEST,
      displayName: "D0xedDev x402 premium API",
      type: "application/json",
      url: "https://api.d0xeddev.com/x402-api/health",
      description:
        "x402-priced data products (hub data, scam scoring, trading signals, agent intelligence). A request without payment receives HTTP 402 carrying a base64 PAYMENT-REQUIRED header that declares the accepted scheme, network, asset, amount and pay-to address; retry with X-PAYMENT (v1) or PAYMENT-SIGNATURE (v2). Settlement currency is USDC — read the network from the 402 challenge rather than assuming it.",
      tags: ["x402", "usdc", "paid", "base"],
      authentication: { type: "x402" },
      status: "active",
      catalogEntryVersion: "1.0.0",
    },
    {
      identifier: "urn:air:d0xeddev.com:api:mesh",
      trustManifest: TRUST_MANIFEST,
      displayName: "NEURAL_MESH memory service",
      type: "application/json",
      url: "https://api.d0xeddev.com/brain",
      description:
        "Read surface of NEURAL_MESH, the D0xedDev agent memory service: node stats, public recall and federation manifest. Write operations require a bearer token and are not exposed publicly.",
      tags: ["memory", "agents", "json"],
      authentication: { type: "http", scheme: "bearer", required: false },
      status: "active",
      catalogEntryVersion: "1.0.0",
    },
  ],
};

export async function GET() {
  return new NextResponse(JSON.stringify(AI_CATALOG), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
