"use client";

import { useEffect, useState } from "react";
import {
  DevioPanel,
  DevioSectionHeader,
  DevioAction,
  DevioMetricCard,
} from "@/app/components/DevioPrimitives";

interface ProvenanceBar {
  source: string;
  count: number;
}

interface MeshStats {
  active_nodes: number;
  version: string;
  provenance_breakdown: ProvenanceBar[];
}

const PROV_COLORS: Record<string, string> = {
  "cron-auto-seed": "#00E5FF",
  "pcm-intel-fetch": "#7C3AED",
  "intuition-mainnet": "#F59E0B",
  d0xeddev: "#0052FF",
  "mcp-bootstrap": "#10B981",
  "bankr-cli": "#EC4899",
  "hermes-session": "#6366F1",
  "hermes-ops": "#14B8A6",
};

function provColor(source: string | null): string {
  if (!source) return "rgba(255,255,255,0.12)";
  const known = PROV_COLORS[source];
  if (known) return known;
  let hash = 0;
  for (let i = 0; i < source.length; i++) {
    hash = source.charCodeAt(i) + ((hash << 5) - hash);
    hash = hash & hash;
  }
  const hue = ((hash % 360) + 360) % 360;
  return `hsl(${hue}, 50%, 42%)`;
}

export default function MeshMemorySection() {
  const [stats, setStats] = useState<MeshStats | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/mesh?action=stats")
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setStats(data as MeshStats);
      })
      .catch(() => {
        if (!cancelled) setOffline(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const maxCount = stats?.provenance_breakdown?.length
    ? Math.max(...stats.provenance_breakdown.map((p) => p.count), 1)
    : 1;

  return (
    <section className="relative mx-auto max-w-[1400px] px-6 pb-[80px]">
      <div className="mb-10 max-w-3xl">
        <DevioSectionHeader
          eyebrow="agentic memory"
          title={
            <>
              <span className="text-base-blue-light">🧠 NEURAL MESH</span>
              {!stats && !offline && (
                <span className="ml-3 inline-block h-3 w-3 animate-pulse rounded-full bg-base-blue" />
              )}
            </>
          }
          copy={
            offline
              ? "mesh status: offline — memory engine is down"
              : stats
                ? `${stats.active_nodes} live nodes · real agentic memory powering every answer`
                : "connecting to Devio's memory mesh…"
          }
        />
      </div>

      {stats && (
        <>
          <DevioPanel tone="subtle" className="mb-8">
            <div className="mb-4 flex flex-wrap gap-3">
              <DevioMetricCard
                value={String(stats.active_nodes)}
                label="active nodes"
              />
              <DevioMetricCard
                value={String(stats.provenance_breakdown?.length ?? 0)}
                label="provenance sources"
              />
              <DevioMetricCard value={stats.version} label="mesh version" />
            </div>

            <div className="space-y-1.5">
              {(stats.provenance_breakdown ?? [])
                .sort((a, b) => b.count - a.count)
                .filter((b) => b.count > 0)
                .map((bar) => {
                  const pct = (bar.count / stats.active_nodes) * 100;
                  const bg = provColor(bar.source);
                  return (
                    <div
                      key={bar.source ?? "unknown"}
                      className="flex items-center gap-2"
                    >
                      <span className="w-[110px] shrink-0 text-right text-[10px] font-black uppercase tracking-[0.12em] text-white/45">
                        {bar.source ?? "unknown"}
                      </span>
                      <div className="h-4 flex-1 rounded-sm bg-white/[0.03]">
                        <div
                          className="h-full rounded-sm"
                          style={{
                            width: `${Math.max((bar.count / maxCount) * 100, 1.5)}%`,
                            backgroundColor: bg,
                            boxShadow: `0 0 10px ${bg}66`,
                          }}
                        />
                      </div>
                      <span className="w-[36px] text-right text-[10px] font-mono tabular-nums text-white/55">
                        {bar.count}
                      </span>
                      <span className="w-[36px] text-right text-[9px] font-mono tabular-nums text-white/30">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                  );
                })}
            </div>
          </DevioPanel>

          <div className="flex flex-wrap gap-3">
            <DevioAction
              href="https://api.d0xeddev.com/brain"
              className="px-8 py-4"
            >
              🧠 OPEN BRAIN
            </DevioAction>
            <a
              href="https://github.com/D0xedDevi0/NEURAL_MESH"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-6 py-4 text-xs font-black uppercase tracking-[0.18em] text-white/70 no-underline transition hover:border-white/30 hover:text-white"
            >
              GitHub · v{stats.version}
            </a>
            <a
              href="/developers"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-6 py-4 text-xs font-black uppercase tracking-[0.18em] text-white/70 no-underline transition hover:border-white/30 hover:text-white"
            >
              INTEGRATE THE MESH
            </a>
          </div>
        </>
      )}
    </section>
  );
}
