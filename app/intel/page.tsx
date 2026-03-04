"use client";

import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import PremiumDataSection from "@/app/components/PremiumDataSection";
import { X402_ENDPOINTS } from "@/lib/x402-config";

const TIERS = [
  {
    name: "Hub Data Feed",
    emoji: "📡",
    price: "0.01 USDC",
    endpoint: "GET /api/hub-data",
    description:
      "Real-time agent hub data including active agent count, network status, and trending token signals.",
    features: [
      "Live hub operational status",
      "Active agent count",
      "Network & chain info",
      "Trending token list",
    ],
    border: "border-base-blue/40",
    badge: "bg-base-blue/10 border-base-blue/30 text-base-blue",
  },
  {
    name: "Deep Agent Intel",
    emoji: "🧠",
    price: "0.05 USDC",
    endpoint: "GET /api/agent-intel",
    description:
      "Deep chain analysis, top agent rankings, market sentiment, and the full scam detection status report.",
    features: [
      "Top agent leaderboard",
      "Market sentiment signals",
      "24h volume & trend data",
      "Scam detection status (9 checks)",
    ],
    border: "border-purple-500/40",
    badge: "bg-purple-500/10 border-purple-500/30 text-purple-400",
  },
  {
    name: "Token Scam Score",
    emoji: "🔬",
    price: "0.01 USDC",
    endpoint: "POST /api/scam-score",
    description:
      "Submit token features and get an ML-powered scam probability score from the trained scikit-learn model.",
    features: [
      "ML scam probability (0–1)",
      "Risk classification (SAFE / RISKY / SCAM)",
      "Feature importance breakdown",
      "Powered by Phase 3 ML pipeline",
    ],
    border: "border-green-500/40",
    badge: "bg-green-500/10 border-green-500/30 text-green-400",
  },
];

const SCAM_CHECKS = [
  { label: "LP Locked", icon: "🔒" },
  { label: "Contract Verified", icon: "✅" },
  { label: "Mint Function", icon: "🏭" },
  { label: "Deployer Age", icon: "📅" },
  { label: "Deployer Balance", icon: "💰" },
  { label: "Holder Concentration", icon: "🎯" },
  { label: "Liquidity Amount", icon: "💧" },
  { label: "Honeypot Simulation", icon: "🍯" },
  { label: "Upgradeable Proxy", icon: "⚠️" },
];

export default function IntelPage() {
  return (
    <PageContainer activePage="intel">
      {/* Header */}
      <section className="pt-32 pb-16 px-4">
        <div className="max-w-7xl mx-auto text-center">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              🧠 PREMIUM ONCHAIN INTELLIGENCE
            </span>
          </div>
          <h2 className="text-5xl font-bold mb-6">
            Premium{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Intel
            </span>
          </h2>
          <p className="text-gray-400 text-xl max-w-2xl mx-auto">
            Access deep chain analysis, ML-powered scam detection, and real-time
            agent intelligence.
            <br />
            <span className="text-base-blue font-semibold">
              Pay with USDC on Base via x402 protocol.
            </span>
          </p>
        </div>
      </section>

      {/* Intel Tiers */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {TIERS.map((tier) => (
              <div
                key={tier.name}
                className={`bg-black/50 border ${tier.border} rounded-2xl p-8 flex flex-col hover:opacity-95 transition`}
              >
                <div className="text-5xl mb-4">{tier.emoji}</div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xl font-bold">{tier.name}</h3>
                  <span
                    className={`px-3 py-1 border rounded-full text-sm font-bold ${tier.badge}`}
                  >
                    {tier.price}
                  </span>
                </div>
                <p className="text-gray-400 text-sm mb-5">{tier.description}</p>
                <ul className="space-y-2 mb-6 flex-1">
                  {tier.features.map((f) => (
                    <li
                      key={f}
                      className="flex items-start gap-2 text-sm text-gray-300"
                    >
                      <span className="text-base-blue mt-0.5">→</span>
                      {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-5 border-t border-base-blue/10">
                  <p className="text-xs text-gray-600 mb-2">Endpoint</p>
                  <code className="text-xs text-base-blue font-mono break-all">
                    {tier.endpoint}
                  </code>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How x402 Works */}
      <section className="pb-20 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-10">
            <h3 className="text-2xl font-bold mb-8 text-center">
              How{" "}
              <span className="bg-gradient-base bg-clip-text text-transparent">
                x402
              </span>{" "}
              Works
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-center">
              {[
                {
                  step: "1",
                  icon: "🔑",
                  title: "Connect Wallet",
                  desc: "Connect your Base wallet with USDC to get started.",
                },
                {
                  step: "2",
                  icon: "💸",
                  title: "Micro-Payment",
                  desc: "The x402 client automatically sends exact USDC to the payment address on Base.",
                },
                {
                  step: "3",
                  icon: "🔓",
                  title: "Data Unlocked",
                  desc: "Your request is processed and premium data is returned instantly.",
                },
              ].map(({ step, icon, title, desc }) => (
                <div key={step} className="flex flex-col items-center">
                  <div className="w-12 h-12 bg-base-blue/20 border border-base-blue/40 rounded-full flex items-center justify-center text-base-blue font-bold text-lg mb-4">
                    {step}
                  </div>
                  <div className="text-3xl mb-3">{icon}</div>
                  <h4 className="font-bold mb-2">{title}</h4>
                  <p className="text-gray-400 text-sm">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Scam Detection Checks */}
      <section className="pb-20 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="bg-black/50 border border-green-500/20 rounded-2xl p-10">
            <h3 className="text-2xl font-bold mb-2">🔬 ML Scam Detection</h3>
            <p className="text-gray-400 text-sm mb-8">
              Phase 3 ML pipeline — scikit-learn model trained on token on-chain
              features. 9 heuristic checks + ML scam probability score.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {SCAM_CHECKS.map(({ label, icon }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 bg-black/40 border border-green-500/20 rounded-lg px-4 py-3 text-sm"
                >
                  <span>{icon}</span>
                  <span className="text-gray-300">{label}</span>
                </div>
              ))}
            </div>
            <div className="mt-8 p-4 bg-green-500/5 border border-green-500/20 rounded-lg text-sm text-gray-400">
              <span className="text-green-400 font-semibold">ML Server:</span>{" "}
              Start with{" "}
              <code className="text-green-400">
                python -m ml.pipelines.train && python -m ml.server
              </code>
              . Set <code className="text-green-400">ML_MODEL_SERVER_URL</code>{" "}
              in <code className="text-green-400">.env</code>.
            </div>
          </div>
        </div>
      </section>

      {/* Live Premium Data: Hub Data */}
      <section className="pb-12 px-4">
        <div className="max-w-5xl mx-auto">
          <PremiumDataSection<Record<string, unknown>>
            endpoint={X402_ENDPOINTS.HUB_DATA.path}
            priceUsdc={X402_ENDPOINTS.HUB_DATA.price}
            title="📡 Live Hub Data"
            description="Real-time agent hub data: active agent count, network status, and trending token signals."
          >
            {(data) => (
              <pre className="bg-black/60 border border-base-blue/10 rounded-xl p-4 text-xs text-green-400 overflow-x-auto max-h-96">
                {JSON.stringify(data, null, 2)}
              </pre>
            )}
          </PremiumDataSection>
        </div>
      </section>

      {/* Live Premium Data: Agent Intel */}
      <section className="pb-20 px-4">
        <div className="max-w-5xl mx-auto">
          <PremiumDataSection<Record<string, unknown>>
            endpoint={X402_ENDPOINTS.AGENT_INTEL.path}
            priceUsdc={X402_ENDPOINTS.AGENT_INTEL.price}
            title="🧠 Deep Agent Intel"
            description="Top agent leaderboard, market sentiment signals, 24h volume, and the full scam detection status report."
          >
            {(data) => (
              <pre className="bg-black/60 border border-base-blue/10 rounded-xl p-4 text-xs text-green-400 overflow-x-auto max-h-96">
                {JSON.stringify(data, null, 2)}
              </pre>
            )}
          </PremiumDataSection>
        </div>
      </section>

      {/* API Links */}
      <section className="pb-20 px-4">
        <div className="max-w-5xl mx-auto text-center">
          <p className="text-gray-500 mb-4">
            Looking for the full API reference?
          </p>
          <Link
            href="/api"
            className="inline-block px-6 py-3 border border-base-blue/40 hover:border-base-blue rounded-lg text-base-blue font-semibold transition"
          >
            View API Docs →
          </Link>
        </div>
      </section>

      {/* Footer */}
    </PageContainer>
  );
}
