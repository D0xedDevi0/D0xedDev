"use client";

import React from "react";

// ── Types ──────────────────────────────────────────────────────────────────────

type PulseColor = "green" | "yellow" | "red" | "gray";

export interface AgentStatusCardProps {
  /** Display name of the subsystem */
  name: string;
  /** Human-readable status label */
  statusLabel: string;
  /** Pulse indicator colour */
  pulseColor: PulseColor;
  /** Emoji icon for the card header */
  icon: string;
  /** Key–value pairs of metrics to display */
  metrics: { label: string; value: string | number }[];
  /** ISO timestamp of last activity (or null) */
  lastActivity: string | null;
}

// ── Pulse colours ──────────────────────────────────────────────────────────────

const PULSE_CLASSES: Record<PulseColor, string> = {
  green: "bg-green-400",
  yellow: "bg-yellow-400",
  red: "bg-red-500",
  gray: "bg-gray-500",
};

const BORDER_CLASSES: Record<PulseColor, string> = {
  green: "border-green-500/30 hover:border-green-500/60",
  yellow: "border-yellow-500/30 hover:border-yellow-500/60",
  red: "border-red-500/30 hover:border-red-500/60",
  gray: "border-white/10 hover:border-white/20",
};

const STATUS_TEXT: Record<PulseColor, string> = {
  green: "text-green-400",
  yellow: "text-yellow-400",
  red: "text-red-400",
  gray: "text-gray-500",
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function formatTimestamp(iso: string | null): string {
  if (!iso) return "never";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const diffMs = Date.now() - d.getTime();
    const diffMins = Math.floor(diffMs / 60_000);
    if (diffMins < 1) return "just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${Math.floor(diffHours / 24)}d ago`;
  } catch {
    return iso;
  }
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function AgentStatusCard({
  name,
  statusLabel,
  pulseColor,
  icon,
  metrics,
  lastActivity,
}: AgentStatusCardProps) {
  return (
    <div
      className={`rounded-2xl border p-6 transition-colors duration-200 ${BORDER_CLASSES[pulseColor]}`}
      style={{ background: "rgba(255,255,255,0.03)" }}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <span className="text-2xl">{icon}</span>
          <h3 className="text-base font-semibold text-white/90">{name}</h3>
        </div>

        {/* Pulse indicator */}
        <div className="flex items-center gap-2">
          <span className={`text-xs font-medium ${STATUS_TEXT[pulseColor]}`}>
            {statusLabel}
          </span>
          <span className="relative flex h-2.5 w-2.5">
            {pulseColor !== "gray" && (
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 ${PULSE_CLASSES[pulseColor]}`}
              />
            )}
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${PULSE_CLASSES[pulseColor]}`}
            />
          </span>
        </div>
      </div>

      {/* Metrics */}
      <div className="space-y-2 mb-4">
        {metrics.map((m) => (
          <div key={m.label} className="flex justify-between items-baseline">
            <span className="text-xs text-white/40">{m.label}</span>
            <span className="text-sm font-mono text-white/80">{m.value}</span>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="pt-3 border-t border-white/5">
        <span className="text-xs text-white/30">
          Last activity:{" "}
          <span className="text-white/50">{formatTimestamp(lastActivity)}</span>
        </span>
      </div>
    </div>
  );
}
