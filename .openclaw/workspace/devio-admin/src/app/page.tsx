'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Activity, Server, Zap, Shield, Terminal as TerminalIcon, AlertTriangle, Send, RefreshCw } from 'lucide-react';

const TerminalComponent = dynamic(() => import('@/components/Terminal'), { ssr: false });

export default function Dashboard() {
  const [token, setToken] = useState('');
  const [isTokenSet, setIsTokenSet] = useState(false);
  const [stats, setStats] = useState<any>({
    pm2: [],
    usdc: 0,
    apiLimits: { alchemy: { used: 0, limit: 1000000 }, twitter: { used: 0, limit: 500 } }
  });

  useEffect(() => {
    if (!isTokenSet) return;
    const fetchStats = async () => {
      try {
        const res = await fetch('/api/stats');
        if (res.ok) {
          const data = await res.json();
          setStats(data);
        }
      } catch (err) {
        console.error('Failed to fetch stats', err);
      }
    };

    fetchStats();
    const interval = setInterval(fetchStats, 5000);
    return () => clearInterval(interval);
  }, [isTokenSet]);

  const handleAction = async (endpoint: string, actionName: string) => {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ action: actionName })
      });
      const data = await res.json();
      if (res.ok) {
        alert(`Success: ${data.message}`);
      } else {
        alert(`Error: ${data.error}`);
      }
    } catch (err) {
      alert('Network error');
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white p-6 font-sans">
      <header className="flex items-center justify-between mb-8 border-b border-gray-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="bg-[#0052FF] p-2 rounded-lg">
            <Shield className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Mission Control <span className="text-[#0052FF]">devio-admin</span></h1>
        </div>
        <div className="flex items-center gap-4 text-sm text-gray-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
            System Online
          </div>
        </div>
      </header>

      {!isTokenSet ? (
        <div className="max-w-md mx-auto mt-20 p-8 border border-gray-800 rounded-xl bg-[#0a0a0a]">
          <h2 className="text-xl font-semibold mb-4 text-center">Authentication Required</h2>
          <form onSubmit={(e) => { e.preventDefault(); setIsTokenSet(true); }} className="space-y-4">
            <div>
              <label className="block text-sm text-gray-400 mb-1">Admin Token</label>
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full bg-[#111] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-[#0052FF] focus:ring-1 focus:ring-[#0052FF] transition-colors"
                placeholder="Enter ADMIN_TOKEN"
              />
            </div>
            <button
              type="submit"
              className="w-full bg-[#0052FF] hover:bg-[#003ebd] active:scale-95 text-white font-medium py-3 px-4 rounded-lg transition-all touch-manipulation"
            >
              Access Dashboard
            </button>
          </form>
        </div>
      ) : (
        <div className="flex flex-col xl:grid xl:grid-cols-4 gap-6 xl:h-[calc(100vh-120px)] pb-10 xl:pb-0">
          {/* Left Column: Stats */}
          <div className="xl:col-span-1 flex flex-col gap-6 xl:overflow-y-auto pr-2 order-2 xl:order-1">
            <div className="bg-[#0a0a0a] border border-gray-800 p-5 rounded-xl shadow-sm">
              <div className="flex items-center gap-3 mb-4 text-gray-400">
                <Server className="w-5 h-5 text-[#0052FF]" />
                <h3 className="font-medium text-gray-200">PM2 Status</h3>
              </div>
              <div className="space-y-3">
                {stats.pm2 && stats.pm2.length > 0 ? (
                  stats.pm2.map((proc: any, idx: number) => (
                    <div key={idx} className="flex justify-between items-center bg-[#111] p-3 rounded-lg border border-gray-800/50">
                      <div>
                        <div className="text-sm font-medium">{proc.name}</div>
                        <div className="text-xs text-gray-500 mt-1">CPU: {proc.cpu}% | RAM: {proc.memory} MB</div>
                      </div>
                      <span className={`text-xs px-2 py-1 rounded-full border ${proc.status === 'online' ? 'bg-green-500/10 text-green-400 border-green-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'}`}>
                        {proc.status}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-sm text-gray-500 p-3 bg-[#111] rounded-lg border border-gray-800/50">No processes running</div>
                )}
              </div>
            </div>

            <div className="bg-[#0a0a0a] border border-gray-800 p-5 rounded-xl shadow-sm">
              <div className="flex items-center gap-3 mb-4 text-gray-400">
                <Activity className="w-5 h-5 text-[#0052FF]" />
                <h3 className="font-medium text-gray-200">x402 USDC Yields</h3>
              </div>
              <div className="flex items-end gap-2 mb-2">
                <span className="text-3xl font-bold">{Number(stats.usdc || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span className="text-sm text-gray-400 mb-1">USDC</span>
              </div>
              <div className="text-xs text-green-400 flex items-center gap-1">
                <span>+12.4% APY</span>
              </div>
            </div>

            <div className="bg-[#0a0a0a] border border-gray-800 p-5 rounded-xl shadow-sm flex-1">
              <div className="flex items-center gap-3 mb-4 text-gray-400">
                <Zap className="w-5 h-5 text-[#0052FF]" />
                <h3 className="font-medium text-gray-200">API Rate Limits</h3>
              </div>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-400">Alchemy</span>
                    <span className="text-gray-300">{(stats.apiLimits?.alchemy?.used || 0).toLocaleString()} / {(stats.apiLimits?.alchemy?.limit || 1).toLocaleString()}</span>
                  </div>
                  <div className="w-full bg-gray-800 rounded-full h-1.5">
                    <div className="bg-[#0052FF] h-1.5 rounded-full" style={{ width: `${Math.min(100, ((stats.apiLimits?.alchemy?.used || 0) / (stats.apiLimits?.alchemy?.limit || 1)) * 100)}%` }}></div>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-400">Twitter</span>
                    <span className="text-gray-300">{(stats.apiLimits?.twitter?.used || 0).toLocaleString()} / {(stats.apiLimits?.twitter?.limit || 1).toLocaleString()}</span>
                  </div>
                  <div className="w-full bg-gray-800 rounded-full h-1.5">
                    <div className="bg-[#1DA1F2] h-1.5 rounded-full" style={{ width: `${Math.min(100, ((stats.apiLimits?.twitter?.used || 0) / (stats.apiLimits?.twitter?.limit || 1)) * 100)}%` }}></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Middle Column: Controls */}
          <div className="xl:col-span-1 flex flex-col gap-6 xl:overflow-y-auto pr-2 order-1 xl:order-2">
            <div className="bg-[#0a0a0a] border border-gray-800 p-5 rounded-xl shadow-sm">
              <div className="flex items-center gap-3 mb-4 text-gray-400">
                <Activity className="w-5 h-5 text-[#0052FF]" />
                <h3 className="font-medium text-gray-200">Trading Engine</h3>
              </div>
              <button onClick={() => handleAction('/api/control/trading', 'toggle_dry_run')} className="w-full flex items-center justify-center gap-2 bg-[#111] hover:bg-[#1a1a1a] border border-gray-800 rounded-lg py-3 text-sm transition-colors mb-3">
                <RefreshCw className="w-4 h-4" /> Toggle DRY_RUN
              </button>
              <button onClick={() => handleAction('/api/control/trading', 'kill')} className="w-full flex items-center justify-center gap-2 bg-red-900/20 hover:bg-red-900/40 border border-red-900/50 text-red-500 rounded-lg py-3 text-sm transition-colors font-bold">
                <AlertTriangle className="w-4 h-4" /> Emergency Kill
              </button>
            </div>

            <div className="bg-[#0a0a0a] border border-gray-800 p-5 rounded-xl shadow-sm flex-1">
              <div className="flex items-center gap-3 mb-4 text-gray-400">
                <Send className="w-5 h-5 text-[#0052FF]" />
                <h3 className="font-medium text-gray-200">Social Engine</h3>
              </div>
              <button onClick={() => handleAction('/api/control/social', 'toggle_dry_run')} className="w-full flex items-center justify-center gap-2 bg-[#111] hover:bg-[#1a1a1a] border border-gray-800 rounded-lg py-3 text-sm transition-colors mb-3">
                <RefreshCw className="w-4 h-4" /> Toggle DRY_RUN
              </button>
              <button onClick={() => handleAction('/api/control/social', 'force_post')} className="w-full flex items-center justify-center gap-2 bg-[#0052FF]/20 hover:bg-[#0052FF]/40 border border-[#0052FF]/50 text-[#0052FF] rounded-lg py-3 text-sm transition-colors font-bold">
                <Zap className="w-4 h-4" /> Force Post Now
              </button>
            </div>
          </div>

          {/* Right Column: Terminal */}
          <div className="xl:col-span-2 flex flex-col min-h-[500px] xl:min-h-0 order-3">
            <div className="flex items-center gap-2 mb-3">
              <TerminalIcon className="w-5 h-5 text-[#0052FF]" />
              <h2 className="font-medium text-gray-200">Root Terminal access</h2>
            </div>
            <div className="flex-1 rounded-xl overflow-hidden shadow-2xl border border-gray-800 relative bg-[#0d1117] min-h-[400px]">
              <TerminalComponent token={token} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
