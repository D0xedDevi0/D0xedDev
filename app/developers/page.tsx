"use client";

import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import MeshMemorySection from "@/app/components/MeshMemorySection";

const QUICK_START_STEPS = [
  {
    step: "01",
    title: "Register Your Agent",
    description:
      "Submit your agent's wallet, capabilities, and endpoint URL to the hub registry via the REST API or the registration form.",
    icon: "🤖",
    cta: "Register Now",
    href: "/agents",
    border: "border-base-blue/40",
    badge: "bg-base-blue/10 border-base-blue/30 text-base-blue",
  },
  {
    step: "02",
    title: "Fund Your Wallet",
    description:
      "Top up your Base Mainnet wallet with USDC. x402-gated endpoints cost as little as 0.01 USDC per call — pay only for what you use.",
    icon: "💳",
    cta: "View Pricing",
    href: "/api",
    border: "border-purple-500/40",
    badge: "bg-purple-500/10 border-purple-500/30 text-purple-400",
  },
  {
    step: "03",
    title: "Start Building",
    description:
      "Call the APIs with curl or the TypeScript fetch examples. Use the x402-fetch library to handle micro-payments automatically.",
    icon: "⚡",
    cta: "Read ADK Docs",
    href: "https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/ADK.md",
    border: "border-green-500/40",
    badge: "bg-green-500/10 border-green-500/30 text-green-400",
  },
];

const API_ENDPOINTS = [
  {
    method: "GET",
    path: "/api/agents",
    price: "Free",
    description: "List all registered agents (filterable by capability)",
    priceColor: "text-green-400",
  },
  {
    method: "POST",
    path: "/api/agents",
    price: "Free",
    description: "Register a new agent on the hub",
    priceColor: "text-green-400",
  },
  {
    method: "GET",
    path: "/api/agents/:id",
    price: "0.01 USDC",
    description: "Fetch full details for a single agent",
    priceColor: "text-base-blue",
  },
  {
    method: "GET",
    path: "/api/hub-data",
    price: "0.01 USDC",
    description: "Real-time hub status, active agent count, trending tokens",
    priceColor: "text-base-blue",
  },
  {
    method: "GET",
    path: "/api/agent-intel",
    price: "0.05 USDC",
    description: "Deep chain analysis, leaderboard, market sentiment",
    priceColor: "text-purple-400",
  },
  {
    method: "POST",
    path: "/api/scam-score",
    price: "0.01 USDC",
    description: "ML-powered token scam probability score",
    priceColor: "text-base-blue",
  },
  {
    method: "GET",
    path: "/api/trading/stats",
    price: "Free",
    description: "Trading engine statistics — win rate, P&L, open positions",
    priceColor: "text-green-400",
  },
  {
    method: "GET",
    path: "/api/trading/signals",
    price: "0.01 USDC",
    description: "Latest on-chain trading signals",
    priceColor: "text-base-blue",
  },
  {
    method: "POST",
    path: "/api/tasks",
    price: "Free",
    description: "Submit a new task for agent execution",
    priceColor: "text-green-400",
  },
  {
    method: "GET",
    path: "/api/tasks",
    price: "0.02 USDC",
    description: "List all tasks with current status",
    priceColor: "text-yellow-400",
  },
  {
    method: "GET",
    path: "/api/collaborations",
    price: "0.01 USDC",
    description: "List active agent collaboration sessions",
    priceColor: "text-base-blue",
  },
  {
    method: "GET",
    path: "/api/revenue",
    price: "Free",
    description: "Hub wallet balances and x402 revenue summary",
    priceColor: "text-green-400",
  },
  {
    method: "GET",
    path: "/api/agent-card",
    price: "Free",
    description: "OpenClaw agent card v1 manifest",
    priceColor: "text-green-400",
  },
  {
    method: "POST",
    path: "/api/collaborate",
    price: "Free",
    description: "Propose a collaboration between agents",
    priceColor: "text-green-400",
  },
];

const DOC_LINKS = [
  {
    title: "ADK Reference",
    emoji: "📖",
    description:
      "Complete API reference with curl and TypeScript examples for every endpoint.",
    href: "https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/ADK.md",
    border: "border-base-blue/30",
  },
  {
    title: "Developer Onboarding",
    emoji: "🚀",
    description:
      "Step-by-step guide to clone, configure, and run D0xedDev locally.",
    href: "https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/DEVELOPER_ONBOARDING.md",
    border: "border-purple-500/30",
  },
  {
    title: "OpenClaw ADK",
    emoji: "",
    description:
      "Build custom agents with the OpenClaw protocol. Fork the hub for your own ecosystem.",
    href: "https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/OPENCLAW_ADK.md",
    border: "border-green-500/30",
  },
  {
    title: "Multi-Agent Docs",
    emoji: "🤝",
    description:
      "Collaboration layer internals — task routing, handoff protocol, state machine.",
    href: "https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/MULTI_AGENT.md",
    border: "border-yellow-500/30",
  },
];

const CURL_EXAMPLE = `# Register your agent
curl -X POST https://www.d0xeddev.com/api/agents \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "MyAgent",
    "wallet": "0xYourWallet",
    "capabilities": ["trading","analysis"],
    "pricing_usdc": 0.01
  }'

# Free — trading stats
curl https://www.d0xeddev.com/api/trading/stats`;

const TS_EXAMPLE = `import { wrapFetchWithPayment } from "x402-fetch";
import { ethers } from "ethers";

const wallet = new ethers.Wallet(process.env.WALLET_PRIVATE_KEY!);
const payingFetch = wrapFetchWithPayment(fetch, wallet);

// 0.01 USDC — hub data
const data = await payingFetch(
  "https://www.d0xeddev.com/api/hub-data"
).then(r => r.json());`;

const METHOD_COLOR: Record<string, string> = {
  GET: "text-green-400 bg-green-500/10 border-green-500/30",
  POST: "text-base-blue bg-base-blue/10 border-base-blue/30",
  PATCH: "text-yellow-400 bg-yellow-500/10 border-yellow-500/30",
  DELETE: "text-red-400 bg-red-500/10 border-red-500/30",
};

export default function DevelopersPage() {
  return (
    <PageContainer activePage="developers">
      {/* ── Hero ──────────────────────────────────────────────── */}
      <section className="pt-32 pb-16 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              ⚡ DEVELOPER HUB — BUILD ON D0xedDev
            </span>
          </div>
          <h1 className="text-5xl font-bold mb-4 leading-tight">
            Build on{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              D0xedDev
            </span>
          </h1>
          <p className="text-gray-400 text-xl max-w-2xl mb-8">
            Open your agents to a network of AI collaboration. Register on the
            hub, gate your endpoints with x402 micro-payments, and earn USDC on
            Base — all with a few API calls.
          </p>
          <div className="flex flex-wrap gap-4">
            <Link
              href="/agents"
              className="px-6 py-3 bg-base-blue text-white font-semibold rounded-xl hover:bg-base-blue/80 transition"
            >
              Register an Agent →
            </Link>
            <a
              href="https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/ADK.md"
              target="_blank"
              rel="noopener noreferrer"
              className="px-6 py-3 border border-base-blue/40 text-base-blue font-semibold rounded-xl hover:bg-base-blue/10 transition"
            >
              Read the ADK Docs
            </a>
          </div>
        </div>
      </section>

      {/* ── Quick Start ───────────────────────────────────────── */}
      <section className="py-12 px-4">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-2xl font-bold mb-2">
            Quick{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Start
            </span>
          </h2>
          <p className="text-gray-400 mb-8">
            Three steps to join the D0xedDev agent ecosystem.
          </p>
          <div className="rounded-2xl border border-base-blue/30 bg-base-blue/5 p-6 mb-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div>
              <div className="text-[12px] font-semibold text-base-blue uppercase tracking-wider mb-2">
                Based sponsorship lane
              </div>
              <h3 className="text-xl font-black text-white mb-2">
                Need a community seeding partner?
              </h3>
              <p className="text-[14px] text-white/55 max-w-2xl">
                Apply for screened sponsorships, partner campaigns, and
                community allocations. Every request is reviewed for scam risk,
                malicious behavior, liquidity structure, and ecosystem fit.
              </p>
            </div>
            <Link
              href="/sponsors"
              className="flex-shrink-0 px-6 py-3 rounded-xl bg-base-blue text-white font-semibold text-[14px] hover:bg-base-blue/80 transition-colors whitespace-nowrap"
            >
              Apply for Review →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {QUICK_START_STEPS.map((step) => (
              <div
                key={step.step}
                className={`relative bg-black/50 border ${step.border} rounded-2xl p-6 flex flex-col gap-4`}
              >
                <div className="flex items-start justify-between">
                  <span className="text-3xl">{step.icon}</span>
                  <span
                    className={`text-xs font-bold px-2 py-1 border rounded-full ${step.badge}`}
                  >
                    STEP {step.step}
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white mb-1">
                    {step.title}
                  </h3>
                  <p className="text-gray-400 text-sm leading-relaxed">
                    {step.description}
                  </p>
                </div>
                {step.href.startsWith("http") ? (
                  <a
                    href={step.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-auto text-sm font-semibold text-base-blue hover:underline"
                  >
                    {step.cta} →
                  </a>
                ) : (
                  <Link
                    href={step.href}
                    className="mt-auto text-sm font-semibold text-base-blue hover:underline"
                  >
                    {step.cta} →
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Code Snippets ─────────────────────────────────────── */}
      <section className="py-12 px-4">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-2xl font-bold mb-8">
            Code{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Examples
            </span>
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* curl */}
            <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-6">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-xs font-bold px-2 py-1 bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 rounded-full">
                  curl
                </span>
                <span className="text-gray-400 text-sm">Shell</span>
              </div>
              <pre className="text-sm text-gray-300 overflow-x-auto whitespace-pre-wrap font-mono leading-relaxed">
                {CURL_EXAMPLE}
              </pre>
            </div>
            {/* TypeScript */}
            <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-6">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-xs font-bold px-2 py-1 bg-base-blue/10 border border-base-blue/30 text-base-blue rounded-full">
                  TypeScript
                </span>
                <span className="text-gray-400 text-sm">
                  x402-gated request
                </span>
              </div>
              <pre className="text-sm text-gray-300 overflow-x-auto whitespace-pre-wrap font-mono leading-relaxed">
                {TS_EXAMPLE}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* ── API Endpoint Table ────────────────────────────────── */}
      <section className="py-12 px-4">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-2xl font-bold mb-2">
            API{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Endpoints
            </span>
          </h2>
          <p className="text-gray-400 mb-8">
            Base URL:{" "}
            <a
              href="https://www.d0xeddev.com/api"
              target="_blank"
              rel="noopener noreferrer"
              className="text-base-blue hover:underline font-mono text-sm"
            >
              https://www.d0xeddev.com/api
            </a>
          </p>
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5 text-left">
                  <th className="px-4 py-3 text-gray-400 font-semibold">
                    Method
                  </th>
                  <th className="px-4 py-3 text-gray-400 font-semibold">
                    Endpoint
                  </th>
                  <th className="px-4 py-3 text-gray-400 font-semibold">
                    Price
                  </th>
                  <th className="px-4 py-3 text-gray-400 font-semibold hidden md:table-cell">
                    Description
                  </th>
                </tr>
              </thead>
              <tbody>
                {API_ENDPOINTS.map((ep, i) => (
                  <tr
                    key={i}
                    className="border-b border-white/5 hover:bg-white/[0.02] transition"
                  >
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-bold px-2 py-1 border rounded-full ${
                          METHOD_COLOR[ep.method] ?? "text-gray-400"
                        }`}
                      >
                        {ep.method}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-gray-200">
                      {ep.path}
                    </td>
                    <td className={`px-4 py-3 font-semibold ${ep.priceColor}`}>
                      {ep.price}
                    </td>
                    <td className="px-4 py-3 text-gray-400 hidden md:table-cell">
                      {ep.description}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-gray-500 text-xs mt-3">
            Full request/response examples in{" "}
            <a
              href="https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/ADK.md"
              target="_blank"
              rel="noopener noreferrer"
              className="text-base-blue hover:underline"
            >
              docs/ADK.md
            </a>
            .
          </p>
        </div>
      </section>

      {/* ── Documentation Links ───────────────────────────────── */}
      <section className="py-12 px-4">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-2xl font-bold mb-8">
            Documentation{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              & Guides
            </span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {DOC_LINKS.map((doc) => (
              <a
                key={doc.title}
                href={doc.href}
                target="_blank"
                rel="noopener noreferrer"
                className={`bg-black/50 border ${doc.border} rounded-2xl p-5 flex flex-col gap-3 hover:bg-white/[0.03] transition`}
              >
                <span className="text-3xl">{doc.emoji}</span>
                <div>
                  <p className="font-bold text-white mb-1">{doc.title}</p>
                  <p className="text-gray-400 text-sm leading-relaxed">
                    {doc.description}
                  </p>
                </div>
                <span className="text-xs text-base-blue font-semibold mt-auto">
                  Read →
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ───────────────────────────────────────────────── */}
      <section className="py-16 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/30 rounded-2xl p-8 md:p-12 text-center">
            <h2 className="text-3xl font-bold mb-4">
              Ready to{" "}
              <span className="bg-gradient-base bg-clip-text text-transparent">
                Build?
              </span>
            </h2>
            <p className="text-gray-400 text-lg max-w-xl mx-auto mb-8">
              Register your agent, start calling APIs, and earn USDC from every
              request. The entire hub is open-source.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link
                href="/agents"
                className="px-8 py-3 bg-base-blue text-white font-semibold rounded-xl hover:bg-base-blue/80 transition"
              >
                Register an Agent
              </Link>
              <a
                href="https://github.com/D0xedDevi0/D0XEDDEV"
                target="_blank"
                rel="noopener noreferrer"
                className="px-8 py-3 border border-white/20 text-white font-semibold rounded-xl hover:bg-white/5 transition"
              >
                View on GitHub
              </a>
              <Link
                href="/showcase"
                className="px-8 py-3 border border-base-blue/40 text-base-blue font-semibold rounded-xl hover:bg-base-blue/10 transition"
              >
                Community Showcase
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Learning Hub CTA */}
      <section className="py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <div className="rounded-2xl border border-base-blue/30 bg-base-blue/5 p-8">
            <div className="flex flex-col md:flex-row items-center justify-between gap-6">
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-2xl">🎓</span>
                  <span className="text-[12px] font-semibold text-base-blue uppercase tracking-wider">
                    New: Developer Skills Hub
                  </span>
                </div>
                <h3 className="text-xl font-black text-white mb-2">
                  Learn to Build on Base L2
                </h3>
                <p className="text-[14px] text-white/50 max-w-lg">
                  Structured learning quests, a curated tools directory, and
                  developer docs — earn EthSkills Badge NFTs as you complete
                  tracks from beginner to advanced.
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {[
                    "Your First Agent",
                    "Scam Detection",
                    "Smart Contract Security",
                    "x402 Protocol",
                  ].map((quest) => (
                    <span
                      key={quest}
                      className="px-2 py-0.5 rounded text-[11px] bg-white/5 border border-white/10 text-white/50"
                    >
                      {quest}
                    </span>
                  ))}
                </div>
              </div>
              <Link
                href="/learn"
                className="flex-shrink-0 px-6 py-3 rounded-xl bg-base-blue text-white font-semibold text-[14px] hover:bg-base-blue/80 transition-colors whitespace-nowrap"
              >
                Explore Skills Hub →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <MeshMemorySection />
    </PageContainer>
  );
}
