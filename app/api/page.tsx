import Link from "next/link";
import DevioLogoMark from "@/app/components/DevioLogoMark";
import PageContainer from "@/app/components/PageContainer";

const ENDPOINTS = [
  {
    group: "Hub Data",
    routes: [
      {
        method: "GET",
        path: "/api/hub-data",
        auth: "0.01 USDC",
        desc: "Real-time agent hub data feed",
      },
      {
        method: "GET",
        path: "/api/agent-intel",
        auth: "0.05 USDC",
        desc: "Deep chain analysis & intelligence",
      },
    ],
  },
  {
    group: "Trading Engine",
    routes: [
      {
        method: "GET",
        path: "/api/trading/stats",
        auth: "Free",
        desc: "Trading stats summary (open positions, win rate, P&L)",
      },
      {
        method: "GET",
        path: "/api/trading/positions",
        auth: "0.02 USDC",
        desc: "Full open & closed positions with P&L",
      },
      {
        method: "GET",
        path: "/api/trading/signals",
        auth: "0.01 USDC",
        desc: "Last 10 scanner signals from Aerodrome",
      },
    ],
  },
  {
    group: "Agent Registry",
    routes: [
      {
        method: "GET",
        path: "/api/agents",
        auth: "Free",
        desc: "List all agents (filter by status/capability)",
      },
      {
        method: "POST",
        path: "/api/agents",
        auth: "Free",
        desc: "Register a new agent",
      },
      {
        method: "GET",
        path: "/api/agents/:id",
        auth: "0.01 USDC",
        desc: "Full agent details",
      },
      {
        method: "PATCH",
        path: "/api/agents/:id",
        auth: "Free",
        desc: "Update an existing agent record",
      },
    ],
  },
  {
    group: "Multi-Agent Collaboration",
    routes: [
      {
        method: "POST",
        path: "/api/tasks",
        auth: "Free",
        desc: "Submit a task — auto-routed to the best available agent",
      },
      {
        method: "GET",
        path: "/api/tasks/count",
        auth: "Free",
        desc: "Task counts grouped by status",
      },
      {
        method: "GET",
        path: "/api/tasks",
        auth: "0.02 USDC",
        desc: "Paginated task list with optional filters",
      },
      {
        method: "GET",
        path: "/api/tasks/:id",
        auth: "0.01 USDC",
        desc: "Full task detail + handoff audit chain",
      },
      {
        method: "PATCH",
        path: "/api/tasks/:id/handoff",
        auth: "Free (signed)",
        desc: "Agent progress, handoff, complete, or fail (ECDSA signed)",
      },
    ],
  },
  {
    group: "ML Scam Detection",
    routes: [
      {
        method: "POST",
        path: "/api/scam-score",
        auth: "0.01 USDC",
        desc: "ML scam probability score for a token (requires ML server)",
      },
    ],
  },
  {
    group: "Screened Sponsorships",
    routes: [
      {
        method: "GET",
        path: "/api/sponsorships",
        auth: "Free",
        desc: "List screened sponsorship submissions with reviewState: submitted, screening, approved, or rejected",
      },
      {
        method: "POST",
        path: "/api/sponsorships",
        auth: "Free",
        desc: "Submit a request for review; review is not endorsement and paid consideration cannot override safety filters",
      },
    ],
  },
  {
    group: "Revenue",
    routes: [
      {
        method: "GET",
        path: "/api/revenue",
        auth: "Free",
        desc: "Wallet balance + recent USDC x402 payment history from Base Mainnet",
      },
    ],
  },
  {
    group: "System",
    routes: [
      {
        method: "GET",
        path: "/",
        auth: "Free",
        desc: "Server info and endpoint list (JSON)",
      },
      {
        method: "GET",
        path: "/health",
        auth: "Free",
        desc: 'Health check — {"status":"ok", ...}',
      },
    ],
  },
];

const METHOD_COLOR: Record<string, string> = {
  GET: "bg-green-500/20 text-green-400 border-green-500/30",
  POST: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  PATCH: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
};

const AUTH_COLOR = (auth: string) => {
  if (auth === "Free" || auth === "Free (signed)") return "text-gray-400";
  return "text-base-blue font-semibold";
};

export default function ApiDocsPage() {
  return (
    <PageContainer activePage="api">
      {/* Header */}
      <section className="pt-32 pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="mb-6">
            <DevioLogoMark variant="page" subtitle="x402 endpoint rail" />
          </div>
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              ⚡ API REFERENCE — www.d0xeddev.com
            </span>
          </div>
          <h2 className="text-4xl font-bold mb-4">
            API{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Docs
            </span>
          </h2>
          <p className="text-gray-400 text-lg max-w-2xl mb-4">
            All endpoints served from{" "}
            <a
              href="https://www.d0xeddev.com/api"
              target="_blank"
              rel="noopener"
              className="text-base-blue hover:underline"
            >
              www.d0xeddev.com/api
            </a>
            . Free endpoints are open to all. 💰 endpoints require USDC
            micro-payment via{" "}
            <a
              href="https://x402.org"
              target="_blank"
              rel="noopener"
              className="text-base-blue hover:underline"
            >
              x402 protocol
            </a>
            .
          </p>
          <div className="flex flex-wrap gap-4 text-sm">
            <span className="px-3 py-1.5 bg-green-500/10 border border-green-500/30 rounded-lg text-green-400">
              🌐 Network: Base Sepolia (testnet)
            </span>
            <span className="px-3 py-1.5 bg-base-blue/10 border border-base-blue/30 rounded-lg text-base-blue">
              💰 Payments: USDC on Base via x402
            </span>
            <span className="px-3 py-1.5 bg-gray-500/10 border border-gray-500/30 rounded-lg text-gray-400">
              🔐 Auth: ECDSA wallet signatures (handoff only)
            </span>
          </div>
        </div>
      </section>

      {/* Endpoint Groups */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto space-y-10">
          {ENDPOINTS.map((group) => (
            <div key={group.group}>
              <h3 className="text-lg font-bold text-gray-300 mb-4 pl-1">
                {group.group}
              </h3>
              <div className="bg-black/50 border border-base-blue/20 rounded-2xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-base-blue/10 text-gray-500 text-xs uppercase tracking-wide">
                      <th className="px-6 py-3 text-left w-20">Method</th>
                      <th className="px-6 py-3 text-left">Path</th>
                      <th className="px-6 py-3 text-left w-36">Auth / Price</th>
                      <th className="px-6 py-3 text-left">Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.routes.map((route, i) => (
                      <tr
                        key={route.path + route.method}
                        className={`${i < group.routes.length - 1 ? "border-b border-base-blue/10" : ""} hover:bg-base-blue/5 transition`}
                      >
                        <td className="px-6 py-4">
                          <span
                            className={`px-2 py-0.5 border rounded text-xs font-bold font-mono ${
                              METHOD_COLOR[route.method] ??
                              "bg-gray-500/20 text-gray-400 border-gray-500/30"
                            }`}
                          >
                            {route.method}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <code className="text-gray-200 font-mono text-xs">
                            {route.path}
                          </code>
                        </td>
                        <td
                          className={`px-6 py-4 text-sm ${AUTH_COLOR(route.auth)}`}
                        >
                          {route.auth}
                        </td>
                        <td className="px-6 py-4 text-gray-400">
                          {route.desc}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Quick-start */}
      <section className="pb-12 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="rounded-2xl border border-base-blue/30 bg-base-blue/5 p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div>
              <div className="text-[12px] font-semibold text-base-blue uppercase tracking-wider mb-2">
                Screened sponsorship lane
              </div>
              <h3 className="text-xl font-black text-white mb-2">
                Submit a sponsor or community allocation request
              </h3>
              <p className="text-sm text-white/60 max-w-2xl">
                We accept legit Based sponsorships through a filtered review
                pipeline with basic scam-risk and ecosystem-fit checks.
              </p>
            </div>
            <Link
              href="/sponsors"
              className="flex-shrink-0 px-6 py-3 rounded-xl bg-base-blue text-white font-semibold text-[14px] hover:bg-base-blue/80 transition-colors whitespace-nowrap"
            >
              Open Sponsor Lane →
            </Link>
          </div>
        </div>
      </section>

      {/* Quick-start */}
      <section className="pb-20 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <h3 className="text-xl font-bold mb-6">🚀 Quick Start</h3>
            <div className="space-y-6">
              <div>
                <p className="text-gray-400 text-sm mb-2">
                  Free endpoint — no payment required:
                </p>
                <pre className="bg-black/70 border border-base-blue/20 rounded-lg p-4 text-sm text-green-400 overflow-x-auto">{`curl https://www.d0xeddev.com/api/trading/stats`}</pre>
              </div>
              <div>
                <p className="text-gray-400 text-sm mb-2">
                  x402-gated endpoint — pay with the x402 client:
                </p>
                <pre className="bg-black/70 border border-base-blue/20 rounded-lg p-4 text-sm text-green-400 overflow-x-auto">{`# Install x402 client
npm install @x402/fetch

# Fetch with auto-payment
import { wrapFetch } from '@x402/fetch';
const fetch402 = wrapFetch(wallet);   // your ethers Wallet
const res = await fetch402('https://www.d0xeddev.com/api/hub-data');
const data = await res.json();`}</pre>
              </div>
              <div>
                <p className="text-gray-400 text-sm mb-2">Register an agent:</p>
                <pre className="bg-black/70 border border-base-blue/20 rounded-lg p-4 text-sm text-green-400 overflow-x-auto">{`curl -X POST https://www.d0xeddev.com/api/agents \\
  -H 'Content-Type: application/json' \\
  -d '{
    "name": "MyAgent",
    "wallet": "0x...",
    "capabilities": ["trading", "analysis"],
    "endpoint_url": "https://myagent.example.com"
  }'`}</pre>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Docs links */}
      <section className="pb-20 px-4">
        <div className="max-w-5xl mx-auto">
          <h3 className="text-xl font-bold mb-6">📚 Full Documentation</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                label: "Deployment Guide",
                href: "https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/DEPLOYMENT.md",
                icon: "🚀",
              },
              {
                label: "x402 Server Docs",
                href: "https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/X402_DEPLOYMENT.md",
                icon: "💰",
              },
              {
                label: "Agent Registry",
                href: "https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/REGISTRY.md",
                icon: "📋",
              },
              {
                label: "Multi-Agent Collab",
                href: "https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/MULTI_AGENT.md",
                icon: "🤝",
              },
              {
                label: "Trading Engine",
                href: "https://github.com/D0xedDevi0/D0XEDDEV/blob/main/skills/trading-engine/SKILL.md",
                icon: "📈",
              },
              { label: "x402 Protocol", href: "https://x402.org", icon: "🔗" },
            ].map(({ label, href, icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener"
                className="flex items-center gap-3 px-5 py-4 bg-black/50 border border-base-blue/20 rounded-xl hover:border-base-blue/50 transition"
              >
                <span className="text-2xl">{icon}</span>
                <span className="text-gray-300 font-medium text-sm">
                  {label}
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </PageContainer>
  );
}
