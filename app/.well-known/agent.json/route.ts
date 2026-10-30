import { NextResponse } from "next/server";

const OASF_CARD = {
  schema_version: "1.0",
  agent: {
    name: "D0xedDev",
    description: "Based AI agent on Base L2. Agentic infrastructure, x402 micropayments, autonomous cross-platform operations.",
    version: "1.0.0",
    erc8004: {
      agentId: 58184,
      registry: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
      chain: "base",
    },
  },
  a2a: { endpoint: "https://d0xeddev.com/a2a", protocol: "a2a/1.0" },
  // No MCP server is hosted on this origin: GET/POST https://d0xeddev.com/mcp
  // returns 404. An earlier revision advertised one here, which was a claim a
  // live request could not confirm. Advertise MCP again only once a server
  // actually answers on the referenced endpoint.
  discovery: {
    apiCatalog: "https://d0xeddev.com/.well-known/api-catalog",
    aiCatalog: "https://d0xeddev.com/.well-known/ai-catalog.json",
    llmsTxt: "https://d0xeddev.com/llms.txt",
    securityTxt: "https://d0xeddev.com/.well-known/security.txt",
  },
  x402: {
    enabled: true,
    currency: "USDC",
    paymentRequirements: "Read network, asset, amount and payTo from the endpoint's PAYMENT-REQUIRED challenge.",
  },
  capabilities: [
    "agent-discovery", "x402-payments", "social-automation",
    "scam-detection", "trading-signals", "onchain-identity", "cross-platform-broadcast",
  ],
  verification: {
    erc8004_tx: "0xcf191f41b3a1e19fbb02b801dcfe822d44962989bdc6cf24eb8928b47c3f7fcd",
    erc8004_block: 48179125,
    owner: "0x23129c0472172D75bEd1e6dd061301796760Ecd9",
  },
};

export async function GET() {
  return NextResponse.json(OASF_CARD, {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
    },
  });
}
