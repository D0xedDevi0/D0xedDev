"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface VestingSchedule {
  category: string;
  totalAmount: number;
  released: number;
  locked: number;
  cliffDate: string;
  vestingEndDate: string;
  percentage: number;
  color: string;
}

const VESTING_DATA: VestingSchedule[] = [
  {
    category: "Founder (100M)",
    totalAmount: 100,
    released: 0,
    locked: 100,
    cliffDate: "Feb 2026",
    vestingEndDate: "Feb 2030",
    percentage: 10,
    color: "from-blue-500 to-blue-600",
  },
  {
    category: "Core Devs (60M)",
    totalAmount: 60,
    released: 0,
    locked: 60,
    cliffDate: "Apr 2026",
    vestingEndDate: "Apr 2030",
    percentage: 6,
    color: "from-purple-500 to-purple-600",
  },
  {
    category: "Advisors (40M)",
    totalAmount: 40,
    released: 0,
    locked: 40,
    cliffDate: "Feb 2027",
    vestingEndDate: "Feb 2029",
    percentage: 4,
    color: "from-pink-500 to-pink-600",
  },
  {
    category: "Seed Investors (100M)",
    totalAmount: 100,
    released: 0,
    locked: 100,
    cliffDate: "Feb 2027",
    vestingEndDate: "Feb 2029",
    percentage: 10,
    color: "from-orange-500 to-orange-600",
  },
];

export default function VestingPage() {
  const [schedules, setSchedules] = useState<VestingSchedule[]>([]);

  useEffect(() => {
    setSchedules(VESTING_DATA);
  }, []);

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
            📅 Vesting Schedule
          </h1>
          <p className="text-gray-400 mb-4">
            Team &amp; investor token unlock timeline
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
              className="text-base-blue font-semibold"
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
              className="text-gray-400 hover:text-base-blue transition"
            >
              Governance
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 pb-16">
        {/* Timeline */}
        <div className="space-y-6 mb-12">
          {schedules.map((schedule, idx) => (
            <div
              key={idx}
              className="bg-slate-800/60 rounded-lg p-6 border border-slate-700"
            >
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-lg font-bold text-white">
                    {schedule.category}
                  </h3>
                  <p className="text-sm text-gray-400">
                    Cliff: {schedule.cliffDate} → Vesting End:{" "}
                    {schedule.vestingEndDate}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-white">
                    {schedule.released}M / {schedule.totalAmount}M
                  </div>
                  <div className="text-xs text-gray-500">
                    {schedule.percentage}% of total supply
                  </div>
                </div>
              </div>

              <div className="w-full bg-slate-900 rounded-full h-4 overflow-hidden">
                <div
                  className={`h-full bg-gradient-to-r ${schedule.color} transition-all`}
                  style={{
                    width: `${(schedule.released / schedule.totalAmount) * 100 || 1}%`,
                  }}
                ></div>
              </div>

              <div className="mt-3 flex justify-between text-xs text-gray-500">
                <span>Released: {schedule.released}M</span>
                <span>Locked: {schedule.locked}M</span>
              </div>
            </div>
          ))}
        </div>

        {/* Summary */}
        <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
          <h2 className="text-xl font-bold text-white mb-4">
            Team Allocation Summary
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <div className="text-sm text-gray-400 mb-1">
                Total Team Tokens
              </div>
              <div className="text-3xl font-bold text-white">200M</div>
            </div>
            <div>
              <div className="text-sm text-gray-400 mb-1">
                Currently Released
              </div>
              <div className="text-3xl font-bold text-green-400">0M</div>
            </div>
            <div>
              <div className="text-sm text-gray-400 mb-1">
                Locked (4yr vesting)
              </div>
              <div className="text-3xl font-bold text-orange-400">200M</div>
            </div>
          </div>
        </div>

        {/* Next Unlock Countdown */}
        <div className="mt-6 bg-slate-800/60 rounded-lg p-6 border border-slate-700">
          <h2 className="text-xl font-bold text-white mb-2">⏳ Next Unlock</h2>
          <p className="text-gray-400">
            Founder cliff expires{" "}
            <span className="text-white font-semibold">Feb 2026</span> — first
            tokens begin linear vesting over 4 years.
          </p>
        </div>
      </div>
    </main>
  );
}
