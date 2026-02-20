'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface TradingStats {
  totalTrades: number;
  winRate: number;
  totalPnlEth: number;
}

interface TradingStatsData {
  openPositionCount: number;
  stats: TradingStats;
}

const STATS_META = [
  {
    key: 'totalTrades',
    label: 'Total Trades',
    emoji: '📊',
    border: 'border-base-blue/30',
    text: 'text-base-blue',
    format: (v: number) => v.toString(),
  },
  {
    key: 'openPositionCount',
    label: 'Open Positions',
    emoji: '📈',
    border: 'border-purple-500/30',
    text: 'text-purple-400',
    format: (v: number) => v.toString(),
  },
  {
    key: 'winRate',
    label: 'Win Rate',
    emoji: '🎯',
    border: 'border-green-500/30',
    text: 'text-green-400',
    format: (v: number) => `${v.toFixed(1)}%`,
  },
  {
    key: 'totalPnlEth',
    label: 'Total P&L',
    emoji: '💰',
    border: 'border-yellow-500/30',
    text: 'text-yellow-400',
    format: (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(6)} ETH`,
  },
];

export default function TradingPage() {
  const [statsData, setStatsData] = useState<TradingStatsData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = () =>
    fetch('/api/trading/stats')
      .then((r) => r.json())
      .then((d) => {
        if (d.status === 'success') setStatsData(d.data);
      })
      .catch(() => {});

  useEffect(() => {
    fetchStats().finally(() => setLoading(false));
  }, []);

  const getStatValue = (key: string): number => {
    if (!statsData) return 0;
    if (key === 'openPositionCount') return statsData.openPositionCount;
    return (statsData.stats as unknown as Record<string, number>)[key] ?? 0;
  };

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
              <Link href="/agents" className="text-gray-300 hover:text-base-blue transition">
                Agents
              </Link>
              <Link href="/trading" className="text-base-blue font-semibold">
                Trading
              </Link>
              <Link href="/tasks" className="text-gray-300 hover:text-base-blue transition">
                Tasks
              </Link>
              <Link href="/intel" className="text-gray-300 hover:text-base-blue transition">
                Intel
              </Link>
              <Link href="/revenue" className="text-gray-300 hover:text-base-blue transition">
                Revenue
              </Link>
              <Link href="/admin" className="text-gray-300 hover:text-base-blue transition">
                Admin
              </Link>
              <Link href="/api" className="text-gray-300 hover:text-base-blue transition">
                API
              </Link>
              <button className="px-4 py-2 bg-base-blue hover:bg-base-blue-dark rounded-lg font-semibold transition glow-base">
                Connect Wallet
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Header */}
      <section className="pt-32 pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">📈 TRADING ENGINE — BASE MAINNET</span>
          </div>
          <h2 className="text-4xl font-bold mb-4">
            Trading <span className="bg-gradient-base bg-clip-text text-transparent">Dashboard</span>
          </h2>
          <p className="text-gray-400 text-lg max-w-2xl">
            Real-time DEX trading engine on Aerodrome Finance. Scans new pools,
            runs the scam detector, and executes swaps on Base with configurable
            take-profit, stop-loss, and max-hold exits.
          </p>
        </div>
      </section>

      {/* Live Stats */}
      <section className="pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            {STATS_META.map(({ key, label, emoji, border, text, format }) => (
              <div
                key={key}
                className={`bg-black/50 border ${border} rounded-xl p-5 text-center hover:opacity-90 transition`}
              >
                <p className="text-2xl mb-2">{emoji}</p>
                <p className={`text-3xl font-bold ${text}`}>
                  {loading ? '…' : format(getStatValue(key))}
                </p>
                <p className="text-gray-500 text-xs uppercase tracking-wide mt-1">{label}</p>
              </div>
            ))}
          </div>
          <p className="text-gray-600 text-xs text-right">
            Free stats · refreshed every 30 s
          </p>
        </div>
      </section>

      {/* Engine Config */}
      <section className="pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <h3 className="text-xl font-bold mb-6">⚙️ Engine Configuration</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              {[
                { label: 'DEX', value: 'Aerodrome Finance (Base)' },
                { label: 'Scan target', value: 'New WETH / USDC pools' },
                { label: 'ETH per trade', value: '0.01 ETH (configurable)' },
                { label: 'Max slippage', value: '5% (500 bps)' },
                { label: 'Take profit', value: '+100% (2×)' },
                { label: 'Stop loss', value: '−50%' },
                { label: 'Max hold time', value: '30 min' },
                { label: 'Max open positions', value: '3' },
                { label: 'Daily loss limit', value: '0.05 ETH' },
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between border-b border-base-blue/10 pb-2">
                  <span className="text-gray-500">{label}</span>
                  <span className="text-gray-200 font-medium">{value}</span>
                </div>
              ))}
            </div>
            <p className="text-gray-600 text-xs mt-4">
              All parameters are configurable via environment variables — see{' '}
              <a
                href="https://github.com/BasedNUKEM/D0XEDDEV/blob/main/skills/trading-engine/SKILL.md"
                target="_blank"
                rel="noopener"
                className="text-base-blue hover:underline"
              >
                SKILL.md
              </a>{' '}
              for details.
            </p>
          </div>
        </div>
      </section>

      {/* Premium: Open Positions */}
      <section className="pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-10 text-center">
            <p className="text-5xl mb-4">🔒</p>
            <h3 className="text-2xl font-bold mb-3">Open Positions &amp; P&amp;L</h3>
            <p className="text-gray-400 mb-6 max-w-xl mx-auto">
              View all open and closed positions with full P&amp;L breakdown,
              entry prices, exit reasons, and trade timestamps.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <div className="px-6 py-3 bg-base-blue/10 border border-base-blue/30 rounded-lg text-left">
                <p className="text-xs text-gray-400 mb-1">Open + closed positions</p>
                <p className="text-base-blue font-semibold">
                  GET /api/trading/positions · <span className="font-bold">0.02 USDC</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Premium: Scanner Signals */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-10 text-center">
            <p className="text-5xl mb-4">🔭</p>
            <h3 className="text-2xl font-bold mb-3">Recent Scanner Signals</h3>
            <p className="text-gray-400 mb-6 max-w-xl mx-auto">
              Last 10 pool signals with safety scores, risk flags, and
              BUY / CAUTION / BLOCK outcomes from the scam detector.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <div className="px-6 py-3 bg-base-blue/10 border border-base-blue/30 rounded-lg text-left">
                <p className="text-xs text-gray-400 mb-1">Recent scanner signals</p>
                <p className="text-base-blue font-semibold">
                  GET /api/trading/signals · <span className="font-bold">0.01 USDC</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How to run */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <h3 className="text-xl font-bold mb-4">🚀 Run the Trading Engine</h3>
            <pre className="bg-black/70 border border-base-blue/20 rounded-lg p-4 text-sm text-green-400 overflow-x-auto">{`# Dry-run (paper trading — safe default)
npx tsx skills/trading-engine/scripts/start-engine.ts

# Live mode (set TRADING_DRY_RUN=false in .env)
TRADING_DRY_RUN=false npx tsx skills/trading-engine/scripts/start-engine.ts`}</pre>
            <p className="text-gray-600 text-xs mt-3">
              Always dry-run first. Set{' '}
              <code className="text-base-blue">ALCHEMY_API_KEY</code> and{' '}
              <code className="text-base-blue">TRADING_WALLET_PRIVATE_KEY</code> in your{' '}
              <code className="text-base-blue">.env</code>.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-4 border-t border-base-blue/20">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center">
          <p className="text-gray-400 mb-4 md:mb-0">
            Built with 💙 by D0xedDev on <span className="text-base-blue font-semibold">Base L2</span>
          </p>
          <Link href="/" className="text-gray-400 hover:text-base-blue transition">
            ← Back to Hub
          </Link>
        </div>
      </footer>
    </main>
  );
}
