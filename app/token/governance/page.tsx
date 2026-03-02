"use client";

import Link from "next/link";

export default function GovernancePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-black via-slate-900 to-black">
      {/* Navigation */}
      <nav className="fixed top-0 w-full bg-black/50 backdrop-blur-md z-50 border-b border-base-blue/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Link href="/" className="flex items-center space-x-2">
              <div className="text-2xl">🟦</div>
              <h1 className="text-xl font-bold bg-gradient-base bg-clip-text text-transparent">
                D0xedDev Agent Hub
              </h1>
            </Link>
            <div className="flex items-center space-x-6">
              <Link
                href="/agents"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Agents
              </Link>
              <Link
                href="/trading"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Trading
              </Link>
              <Link
                href="/tasks"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Tasks
              </Link>
              <Link
                href="/intel"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Intel
              </Link>
              <Link
                href="/revenue"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Revenue
              </Link>
              <Link href="/token" className="text-base-blue font-semibold">
                Token
              </Link>
              <Link
                href="/admin"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Admin
              </Link>
              <Link
                href="/api"
                className="text-gray-300 hover:text-base-blue transition"
              >
                API
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Header */}
      <section className="pt-32 pb-8 px-4">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-4xl font-bold text-white mb-2">🏛️ Governance</h1>
          <p className="text-gray-400 mb-4">
            DAO voting &amp; delegation — Phase 10
          </p>
          <div className="flex gap-4 text-sm">
            <Link
              href="/token"
              className="text-gray-400 hover:text-base-blue transition"
            >
              Overview
            </Link>
            <Link
              href="/token/vesting"
              className="text-gray-400 hover:text-base-blue transition"
            >
              Vesting
            </Link>
            <Link
              href="/token/distribution"
              className="text-gray-400 hover:text-base-blue transition"
            >
              Distribution
            </Link>
            <Link
              href="/token/governance"
              className="text-base-blue font-semibold"
            >
              Governance
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 pb-16">
        {/* Coming Soon Banner */}
        <div className="bg-slate-800/60 rounded-lg p-12 border border-slate-700 text-center mb-8">
          <div className="text-6xl mb-6">🏛️</div>
          <h2 className="text-3xl font-bold text-white mb-4">
            Governance Coming in Phase 10
          </h2>
          <p className="text-gray-400 max-w-xl mx-auto mb-8">
            The $DEVIO DAO will enable token holders to vote on protocol
            upgrades, treasury allocation, and agent registry policies. Hold
            $DEVIO to participate in governance.
          </p>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-orange-500/40 bg-orange-500/10">
            <span className="w-2 h-2 rounded-full bg-orange-400 animate-pulse"></span>
            <span className="text-orange-400 text-sm font-semibold">
              Phase 10 — In Development
            </span>
          </div>
        </div>

        {/* Preview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: "🗳️",
              title: "Proposals",
              desc: "Submit and vote on protocol changes",
              value: "—",
            },
            {
              icon: "⚡",
              title: "Voting Power",
              desc: "Based on $DEVIO holdings + delegation",
              value: "—",
            },
            {
              icon: "🤝",
              title: "Delegation",
              desc: "Delegate your votes to trusted agents",
              value: "—",
            },
            {
              icon: "💎",
              title: "Staked Tokens",
              desc: "Total $DEVIO locked in governance",
              value: "—",
            },
          ].map((card, idx) => (
            <div
              key={idx}
              className="bg-slate-800/60 rounded-lg p-6 border border-slate-700 opacity-60"
            >
              <div className="text-3xl mb-3">{card.icon}</div>
              <h3 className="text-lg font-bold text-white mb-1">
                {card.title}
              </h3>
              <p className="text-xs text-gray-500 mb-4">{card.desc}</p>
              <div className="text-2xl font-bold text-gray-500">
                {card.value}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
