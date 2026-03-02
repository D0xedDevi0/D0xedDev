"use client";

import Link from "next/link";

interface AllocationData {
  category: string;
  amount: number;
  percentage: number;
  color: string;
  description: string;
}

const ALLOCATION: AllocationData[] = [
  {
    category: "Community Rewards",
    amount: 400,
    percentage: 40,
    color: "bg-green-500",
    description: "Agent earnings, staking, referrals",
  },
  {
    category: "Treasury",
    amount: 300,
    percentage: 30,
    color: "bg-blue-500",
    description: "Uniswap liquidity, reserves, growth fund",
  },
  {
    category: "Team",
    amount: 200,
    percentage: 20,
    color: "bg-purple-500",
    description: "4-year vesting (1-month cliff)",
  },
  {
    category: "Seed Investors",
    amount: 100,
    percentage: 10,
    color: "bg-orange-500",
    description: "1-year cliff, 2-year vesting",
  },
];

export default function DistributionPage() {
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
          <h1 className="text-4xl font-bold text-white mb-2">
            📊 Token Distribution
          </h1>
          <p className="text-gray-400 mb-4">
            1,000,000,000 $DEVIO allocation breakdown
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
              className="text-base-blue font-semibold"
            >
              Distribution
            </Link>
            <Link
              href="/token/governance"
              className="text-gray-400 hover:text-base-blue transition"
            >
              Governance
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-12">
          {/* Visual representation */}
          <div className="lg:col-span-1 flex flex-col justify-center items-center gap-4">
            <div className="w-56 h-56 rounded-full border-8 border-slate-700 flex items-center justify-center bg-slate-800/60">
              <div className="text-center">
                <div className="text-4xl font-bold text-white">1B</div>
                <div className="text-sm text-gray-400">Total Supply</div>
              </div>
            </div>
            {/* Legend */}
            <div className="space-y-2 w-full">
              {ALLOCATION.map((item) => (
                <div key={item.category} className="flex items-center gap-2">
                  <div className={`w-3 h-3 rounded-full ${item.color}`}></div>
                  <span className="text-sm text-gray-400">{item.category}</span>
                  <span className="ml-auto text-sm font-bold text-white">
                    {item.percentage}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Breakdown Table */}
          <div className="lg:col-span-2 space-y-4">
            {ALLOCATION.map((item, idx) => (
              <div
                key={idx}
                className="bg-slate-800/60 rounded-lg p-4 border border-slate-700"
              >
                <div className="flex justify-between items-center mb-2">
                  <h3 className="text-lg font-bold text-white">
                    {item.category}
                  </h3>
                  <span className="text-2xl font-bold text-white">
                    {item.amount}M
                  </span>
                </div>
                <p className="text-sm text-gray-400 mb-3">{item.description}</p>
                <div className="w-full bg-slate-900 rounded-full h-3 overflow-hidden">
                  <div
                    className={`h-full ${item.color}`}
                    style={{ width: `${item.percentage}%` }}
                  ></div>
                </div>
                <div className="mt-2 text-right">
                  <span className="text-sm font-bold text-white">
                    {item.percentage}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Key Dates */}
        <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
          <h2 className="text-xl font-bold text-white mb-6">🗓️ Key Dates</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="border-l-4 border-green-500 pl-4">
              <div className="text-sm text-gray-400">Launch</div>
              <div className="text-lg font-bold text-white">Feb 2026</div>
              <p className="text-xs text-gray-500 mt-1">Uniswap pool live</p>
            </div>
            <div className="border-l-4 border-purple-500 pl-4">
              <div className="text-sm text-gray-400">First Unlock</div>
              <div className="text-lg font-bold text-white">Mar 2026</div>
              <p className="text-xs text-gray-500 mt-1">
                Founder cliff expires
              </p>
            </div>
            <div className="border-l-4 border-blue-500 pl-4">
              <div className="text-sm text-gray-400">Year 1 Vesting</div>
              <div className="text-lg font-bold text-white">Feb 2027</div>
              <p className="text-xs text-gray-500 mt-1">
                Investor cliff expires
              </p>
            </div>
            <div className="border-l-4 border-orange-500 pl-4">
              <div className="text-sm text-gray-400">Full Unlock</div>
              <div className="text-lg font-bold text-white">Feb 2030</div>
              <p className="text-xs text-gray-500 mt-1">Team vesting ends</p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
