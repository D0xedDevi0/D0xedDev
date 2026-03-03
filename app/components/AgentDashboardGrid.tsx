"use client";

import React from "react";
import AgentStatusCard, {
  type AgentStatusCardProps,
} from "@/app/components/AgentStatusCard";

// ── Types ──────────────────────────────────────────────────────────────────────

export interface AgentDashboardGridProps {
  cards: AgentStatusCardProps[];
  loading?: boolean;
}

// ── Skeleton card ──────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div
      className="rounded-2xl border border-white/10 p-6 animate-pulse"
      style={{ background: "rgba(255,255,255,0.02)" }}
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-white/10" />
          <div className="w-32 h-4 rounded bg-white/10" />
        </div>
        <div className="w-16 h-3 rounded bg-white/10" />
      </div>
      <div className="space-y-2 mb-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex justify-between">
            <div className="w-24 h-3 rounded bg-white/10" />
            <div className="w-16 h-3 rounded bg-white/10" />
          </div>
        ))}
      </div>
      <div className="pt-3 border-t border-white/5">
        <div className="w-40 h-3 rounded bg-white/10" />
      </div>
    </div>
  );
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function AgentDashboardGrid({
  cards,
  loading = false,
}: AgentDashboardGridProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {cards.map((card) => (
        <AgentStatusCard key={card.name} {...card} />
      ))}
    </div>
  );
}
