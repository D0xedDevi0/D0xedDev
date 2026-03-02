"use client";

import Link from "next/link";
import NavBar from "@/app/components/NavBar";
import Footer from "@/app/components/Footer";

export default function GovernancePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-black via-slate-900 to-black">
      {/* Navigation */}
      <NavBar activePage="token" />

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
