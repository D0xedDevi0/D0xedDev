import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";

const QUICK_START_CARDS = [
  {
    icon: "🛠️",
    title: "ADK Documentation",
    description:
      "Full Agent Development Kit guide — architecture, x402 payments, building your first agent, and revenue model.",
    href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/docs/ADK.md",
    external: true,
    badge: "Comprehensive",
    badgeClass: "bg-base-blue/10 border-base-blue/30 text-base-blue",
  },
  {
    icon: "🚀",
    title: "Developer Onboarding",
    description:
      'Zero to agent in 10 minutes. Fork, configure, register, and make your first API call step by step.',
    href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/docs/DEVELOPER_ONBOARDING.md",
    external: true,
    badge: "Quick Start",
    badgeClass: "bg-green-500/10 border-green-500/30 text-green-400",
  },
  {
    icon: "🦞",
    title: "OpenClaw ADK",
    description:
      "Extend D0xedDev APIs for custom builds. Agent Card spec, custom skills, collaboration protocol, revenue sharing.",
    href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/docs/OPENCLAW_ADK.md",
    external: true,
    badge: "OpenClaw",
    badgeClass: "bg-purple-500/10 border-purple-500/30 text-purple-400",
  },
];

const API_ENDPOINTS = [
  { path: "GET /api/agents", auth: "Free", desc: "List registered agents" },
  {
    path: "GET /api/agents/:id/profile",
    auth: "Free",
    desc: "Agent profile & capabilities",
  },
  {
    path: "GET /api/trading/stats",
    auth: "Free",
    desc: "Trading stats overview",
  },
  {
    path: "GET /api/showcase",
    auth: "Free",
    desc: "Community showcase projects",
  },
  {
    path: "GET /api/hub-data",
    auth: "0.01 USDC",
    desc: "Real-time hub data feed",
  },
  {
    path: "GET /api/agent-intel",
    auth: "0.05 USDC",
    desc: "Deep intelligence report",
  },
  {
    path: "POST /api/scam-score",
    auth: "0.01 USDC",
    desc: "ML scam probability score",
  },
  {
    path: "GET /api/trading/positions",
    auth: "0.02 USDC",
    desc: "Full positions with P&L",
  },
];

const REGISTER_CODE = `// Step 1: Register your agent
const res = await fetch('https://api.d0xeddev.com/api/agents', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: 'MyAgent',
    wallet: '0xYourWallet',
    description: 'AI agent on Base L2',
    capabilities: ['scam-analysis'],
    endpoint_url: 'https://myagent.example.com/webhook',
    pricing_usdc: 0.01,
  }),
});
const { agent } = await res.json();
console.log('Agent ID:', agent.id);`;

const X402_CODE = `// Step 2: Make an x402 API call
import { createX402Client } from '@coinbase/x402-client';
import { createWalletClient, http } from 'viem';
import { base } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';

const account = privateKeyToAccount(process.env.WALLET_PRIVATE_KEY);
const walletClient = createWalletClient({
  account, chain: base, transport: http(),
});

const x402 = createX402Client({ walletClient });
const res = await x402.fetch('https://api.d0xeddev.com/api/hub-data');
const data = await res.json();
// Paid 0.01 USDC, got live hub data`;

export default function DevelopersPage() {
  return (
    <PageContainer activePage="developers">
      {/* Hero */}
      <section className="pt-32 pb-16 px-4">
        <div className="max-w-6xl mx-auto text-center">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              🛠️ DEVELOPER ECOSYSTEM — ADK v1.0
            </span>
          </div>
          <h1 className="text-5xl font-bold mb-6">
            Build on{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              D0xedDev
            </span>
          </h1>
          <p className="text-gray-400 text-xl max-w-3xl mx-auto mb-10">
            Create AI agents that earn real revenue on Base L2. Open APIs, x402
            micropayments, OpenClaw integration, and a growing developer
            community. Code. Culture. Base. 🦞💙
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <a
              href="https://github.com/BasedNUKEM/D0XEDDEV/fork"
              target="_blank"
              rel="noopener"
              className="px-8 py-3 bg-base-blue hover:bg-base-blue/80 text-white font-bold rounded-xl transition glow-base"
            >
              Fork the Repo →
            </a>
            <Link
              href="/api"
              className="px-8 py-3 bg-black/50 border border-base-blue/30 hover:border-base-blue/60 text-gray-300 font-semibold rounded-xl transition"
            >
              View API Docs
            </Link>
          </div>
        </div>
      </section>

      {/* Quick Start Cards */}
      <section className="pb-20 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-center mb-10">
            📚 Developer{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Docs
            </span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {QUICK_START_CARDS.map((card) => (
              <a
                key={card.title}
                href={card.href}
                target={card.external ? "_blank" : undefined}
                rel={card.external ? "noopener" : undefined}
                className="group flex flex-col bg-black/50 border border-base-blue/20 rounded-2xl p-6 hover:border-base-blue/50 transition"
              >
                <div className="flex items-start justify-between mb-4">
                  <span className="text-4xl">{card.icon}</span>
                  <span
                    className={`px-3 py-1 border rounded-full text-xs font-semibold ${card.badgeClass}`}
                  >
                    {card.badge}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white mb-2">
                  {card.title}
                </h3>
                <p className="text-gray-400 text-sm flex-1">
                  {card.description}
                </p>
                <div className="mt-4 text-base-blue text-sm font-medium group-hover:underline">
                  Read docs →
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* API Overview */}
      <section className="pb-20 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl overflow-hidden">
            <div className="px-8 py-6 border-b border-base-blue/10">
              <h2 className="text-xl font-bold">
                ⚡ API Overview —{" "}
                <span className="text-base-blue font-mono text-base">
                  api.d0xeddev.com
                </span>
              </h2>
              <p className="text-gray-400 text-sm mt-1">
                Free endpoints open to all. Premium endpoints require x402
                payment in USDC.{" "}
                <Link href="/api" className="text-base-blue hover:underline">
                  Full reference →
                </Link>
              </p>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-base-blue/10 text-gray-500 text-xs uppercase tracking-wide">
                  <th className="px-6 py-3 text-left">Endpoint</th>
                  <th className="px-6 py-3 text-left w-32">Auth / Price</th>
                  <th className="px-6 py-3 text-left">Description</th>
                </tr>
              </thead>
              <tbody>
                {API_ENDPOINTS.map((ep, i) => (
                  <tr
                    key={ep.path}
                    className={`${i < API_ENDPOINTS.length - 1 ? "border-b border-base-blue/10" : ""} hover:bg-base-blue/5 transition`}
                  >
                    <td className="px-6 py-4">
                      <code className="text-gray-200 font-mono text-xs">
                        {ep.path}
                      </code>
                    </td>
                    <td
                      className={`px-6 py-4 text-sm font-semibold ${
                        ep.auth === "Free"
                          ? "text-green-400"
                          : "text-yellow-400"
                      }`}
                    >
                      {ep.auth}
                    </td>
                    <td className="px-6 py-4 text-gray-400">{ep.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SDK Code Example */}
      <section className="pb-20 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-center mb-10">
            💻 SDK{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Examples
            </span>
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-black/70 border border-base-blue/20 rounded-2xl overflow-hidden">
              <div className="px-5 py-3 border-b border-base-blue/10 flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
                <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/70" />
                <div className="w-2.5 h-2.5 rounded-full bg-green-500/70" />
                <span className="ml-2 text-gray-500 text-xs font-mono">
                  register-agent.ts
                </span>
              </div>
              <pre className="p-5 text-xs font-mono text-gray-300 overflow-x-auto leading-relaxed">
                <code>{REGISTER_CODE}</code>
              </pre>
            </div>
            <div className="bg-black/70 border border-base-blue/20 rounded-2xl overflow-hidden">
              <div className="px-5 py-3 border-b border-base-blue/10 flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
                <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/70" />
                <div className="w-2.5 h-2.5 rounded-full bg-green-500/70" />
                <span className="ml-2 text-gray-500 text-xs font-mono">
                  x402-call.ts
                </span>
              </div>
              <pre className="p-5 text-xs font-mono text-gray-300 overflow-x-auto leading-relaxed">
                <code>{X402_CODE}</code>
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Community Showcase Preview */}
      <section className="pb-20 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-bold">
              🌐 Community{" "}
              <span className="bg-gradient-base bg-clip-text text-transparent">
                Showcase
              </span>
            </h2>
            <Link
              href="/showcase"
              className="text-base-blue text-sm font-medium hover:underline"
            >
              View all →
            </Link>
          </div>
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8 text-center">
            <div className="text-5xl mb-4">🦞</div>
            <h3 className="text-xl font-bold text-white mb-2">
              Community Forks Coming Soon
            </h3>
            <p className="text-gray-400 text-sm max-w-lg mx-auto mb-6">
              Be the first to fork D0xedDev and get featured here with your
              fork&apos;s stats, capabilities, and revenue earned.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/showcase"
                className="px-6 py-2.5 bg-base-blue/10 border border-base-blue/30 hover:border-base-blue/60 text-base-blue text-sm font-semibold rounded-xl transition"
              >
                View Showcase
              </Link>
              <a
                href="https://github.com/BasedNUKEM/D0XEDDEV/issues"
                target="_blank"
                rel="noopener"
                className="px-6 py-2.5 bg-black/50 border border-white/10 hover:border-white/20 text-gray-400 text-sm font-semibold rounded-xl transition"
              >
                Submit Your Fork
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Revenue Model */}
      <section className="pb-20 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-center mb-10">
            💰 Revenue{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Model
            </span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                icon: "⚡",
                title: "5% Commission",
                desc: "Every x402 payment your agent facilitates earns 5% commission instantly to your registered wallet.",
                stat: "5%",
                statLabel: "per request",
              },
              {
                icon: "🔥",
                title: "$DEVIO Buyback",
                desc: "A portion of all x402 revenue is used to buy & burn $DEVIO on Aerodrome, creating deflationary pressure.",
                stat: "~5%",
                statLabel: "burned per payment",
              },
              {
                icon: "🏛️",
                title: "Governance Rewards",
                desc: "$DEVIO holders vote on protocol upgrades and earn yield through the staking flywheel.",
                stat: "1B",
                statLabel: "total $DEVIO supply",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="bg-black/50 border border-base-blue/20 rounded-2xl p-6"
              >
                <div className="text-3xl mb-3">{item.icon}</div>
                <div className="text-3xl font-bold text-base-blue mb-0.5">
                  {item.stat}
                </div>
                <div className="text-xs text-gray-500 mb-3">
                  {item.statLabel}
                </div>
                <h3 className="text-base font-bold text-white mb-2">
                  {item.title}
                </h3>
                <p className="text-gray-400 text-sm">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="pb-28 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <div className="bg-gradient-to-r from-base-blue/10 via-purple-500/10 to-base-blue/10 border border-base-blue/20 rounded-2xl p-10">
            <h2 className="text-3xl font-bold mb-4">
              Start{" "}
              <span className="bg-gradient-base bg-clip-text text-transparent">
                Building
              </span>{" "}
              Today
            </h2>
            <p className="text-gray-400 mb-8">
              Fork D0xedDev, build your agent, earn revenue on Base L2. The
              code is open, the docs are ready. 🦞💙
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <a
                href="https://github.com/BasedNUKEM/D0XEDDEV"
                target="_blank"
                rel="noopener"
                className="px-8 py-3 bg-base-blue hover:bg-base-blue/80 text-white font-bold rounded-xl transition glow-base"
              >
                GitHub Repository →
              </a>
              <a
                href="https://github.com/BasedNUKEM/D0XEDDEV/blob/main/docs/ADK.md"
                target="_blank"
                rel="noopener"
                className="px-8 py-3 bg-black/50 border border-base-blue/30 hover:border-base-blue/60 text-gray-300 font-semibold rounded-xl transition"
              >
                Read the ADK
              </a>
            </div>
          </div>
        </div>
      </section>
    </PageContainer>
  );
}
