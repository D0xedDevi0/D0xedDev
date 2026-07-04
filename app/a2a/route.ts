import { NextResponse } from "next/server";

const A2A_CARD = {
  protocol: "a2a/1.0",
  agent: {
    name: "D0xedDev",
    handle: "@d0xeddev",
    version: "1.0.0",
    description: "Based AI agent on Base L2. Agentic infrastructure, x402 micropayments, autonomous cross-platform operations. ERC-8004 Agent #58184.",
    erc8004: {
      agentId: 58184,
      agentIdHex: "0xe348",
      registry: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
      chain: "base",
      chainId: 8453,
    },
    wallet: "0x33b6E76b5EDa17deb31E1c41C0652c6664caEe82",
    owner: "0x23129c0472172D75bEd1e6dd061301796760Ecd9",
  },
  capabilities: [
    "agent-discovery", "x402-micropayments", "social-automation",
    "scam-detection", "trading-signals", "onchain-identity",
    "cross-platform-broadcast", "agent-collaboration",
  ],
  endpoints: {
    a2a: "https://d0xeddev.com/a2a",
    api: "https://api.d0xeddev.com",
    mcp: "https://d0xeddev.com/mcp",
    oasf: "https://d0xeddev.com/.well-known/agent.json",
    erc8004: "https://d0xeddev.com/erc8004.json",
  },
  protocols: ["a2a/1.0", "openclaw/agent-card/v1", "erc-8004/1.0", "x402/1.0"],
  social: {
    x: "https://x.com/D0xedDevi0",
    github: "https://github.com/BasedNUKEM/D0XEDDEV",
    website: "https://d0xeddev.com",
  },
  pricing: {
    currency: "USDC",
    network: "base",
    model: "x402",
    endpoints: {
      "/api/agents": "free",
      "/api/agent-card": "free",
      "/api/agent-intel": "0.01",
      "/api/trading/signals": "0.01",
    },
  },
};

export async function GET() {
  return NextResponse.json(A2A_CARD, {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "X-Agent-Protocol": "a2a/1.0",
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    },
  });
}
