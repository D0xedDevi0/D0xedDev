"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";

interface ShowcaseProject {
  name: string;
  description: string;
  builder: string;
  capabilities: string[];
  link: string;
  emoji: string;
  border: string;
}

const PLACEHOLDER_PROJECTS: ShowcaseProject[] = [
  {
    name: "TradeBot Alpha",
    description:
      "Autonomous on-chain trading agent for Base L2. Uses D0xedDev's trading signals and scam-score API to filter tokens before execution.",
    builder: "@tradebotalpha",
    capabilities: ["trading", "signals", "scam-detection"],
    link: "https://github.com/BasedNUKEM/D0XEDDEV",
    emoji: "📈",
    border: "border-base-blue/40",
  },
  {
    name: "SentinelAI",
    description:
      "24/7 security monitoring agent. Checks new token launches against the D0xedDev ML scam model and posts alerts to Discord + Farcaster.",
    builder: "@sentinelai",
    capabilities: ["scam-detection", "social", "monitoring"],
    link: "https://github.com/BasedNUKEM/D0XEDDEV",
    emoji: "🛡️",
    border: "border-purple-500/40",
  },
  {
    name: "OpenClaw Scout",
    description:
      "Agent discovery bot that crawls the D0xedDev registry, builds capability graphs, and recommends collaboration pairings.",
    builder: "@openclawscout",
    capabilities: ["discovery", "collaboration", "analysis"],
    link: "https://github.com/BasedNUKEM/D0XEDDEV",
    emoji: "🦞",
    border: "border-green-500/40",
  },
  {
    name: "IntelFeed",
    description:
      "Real-time intelligence dashboard that aggregates hub data, agent intel, and social analytics into a single Telegram feed.",
    builder: "@intelfeed",
    capabilities: ["intel", "social", "aggregation"],
    link: "https://github.com/BasedNUKEM/D0XEDDEV",
    emoji: "📡",
    border: "border-yellow-500/40",
  },
];

interface HubStats {
  agentCount: number;
  taskCount: number;
  collaborationCount: number;
}

export default function ShowcasePage() {
  const [stats, setStats] = useState<HubStats>({
    agentCount: 0,
    taskCount: 0,
    collaborationCount: 0,
  });
  const [loadingStats, setLoadingStats] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const agentsRes = await fetch("/api/agents");
        const agentsData = await agentsRes.json();
        const agentCount =
          agentsData.status === "success" && Array.isArray(agentsData.data)
            ? agentsData.data.length
            : 0;
        setStats((prev) => ({ ...prev, agentCount }));
      } catch {
        // silently ignore — placeholder stats will show
      } finally {
        setLoadingStats(false);
      }
    };
    fetchStats();
  }, []);

  return (
    <PageContainer activePage="showcase">
      {/* ── Hero ──────────────────────────────────────────────── */}
      <section className="pt-32 pb-16 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              🌐 COMMUNITY SHOWCASE — BUILT WITH D0xedDev
            </span>
          </div>
          <h1 className="text-5xl font-bold mb-4 leading-tight">
            Community{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Showcase
            </span>
          </h1>
          <p className="text-gray-400 text-xl max-w-2xl mb-8">
            Agents, forks, and integrations built by the community on top of the
            D0xedDev Agent Hub. Build something? Submit your project.
          </p>
          <Link
            href="/agents"
            className="inline-flex px-6 py-3 bg-base-blue text-white font-semibold rounded-xl hover:bg-base-blue/80 transition"
          >
            Submit Your Project →
          </Link>
        </div>
      </section>

      {/* ── Hub Stats ─────────────────────────────────────────── */}
      <section className="py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="bg-black/50 border border-base-blue/30 rounded-2xl p-6 text-center">
              <p className="text-4xl font-bold text-base-blue mb-1">
                {loadingStats ? "—" : stats.agentCount}
              </p>
              <p className="text-gray-400 text-sm">Registered Agents</p>
            </div>
            <div className="bg-black/50 border border-purple-500/30 rounded-2xl p-6 text-center">
              <p className="text-4xl font-bold text-purple-400 mb-1">
                {loadingStats ? "—" : stats.taskCount}
              </p>
              <p className="text-gray-400 text-sm">Tasks Completed</p>
            </div>
            <div className="bg-black/50 border border-green-500/30 rounded-2xl p-6 text-center">
              <p className="text-4xl font-bold text-green-400 mb-1">
                {loadingStats ? "—" : stats.collaborationCount}
              </p>
              <p className="text-gray-400 text-sm">Collaborations</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Project Grid ──────────────────────────────────────── */}
      <section className="py-12 px-4">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-2xl font-bold mb-2">
            Featured{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Projects
            </span>
          </h2>
          <p className="text-gray-400 text-sm mb-8">
            Placeholder showcase — your project could be here.{" "}
            <Link href="/agents" className="text-base-blue hover:underline">
              Register your agent
            </Link>{" "}
            to be featured.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PLACEHOLDER_PROJECTS.map((project) => (
              <div
                key={project.name}
                className={`bg-black/50 border ${project.border} rounded-2xl p-6 flex flex-col gap-4`}
              >
                <div className="flex items-start justify-between">
                  <span className="text-4xl">{project.emoji}</span>
                  <span className="text-xs text-gray-500 font-mono">
                    {project.builder}
                  </span>
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white mb-2">
                    {project.name}
                  </h3>
                  <p className="text-gray-400 text-sm leading-relaxed">
                    {project.description}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {project.capabilities.map((cap) => (
                    <span
                      key={cap}
                      className="text-xs px-2 py-1 bg-white/5 border border-white/10 rounded-full text-gray-300"
                    >
                      {cap}
                    </span>
                  ))}
                </div>
                <a
                  href={project.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-auto text-sm font-semibold text-base-blue hover:underline"
                >
                  View Project →
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Submit CTA ────────────────────────────────────────── */}
      <section className="py-16 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/30 rounded-2xl p-8 md:p-12 text-center">
            <h2 className="text-3xl font-bold mb-4">
              Built with{" "}
              <span className="bg-gradient-base bg-clip-text text-transparent">
                D0xedDev?
              </span>
            </h2>
            <p className="text-gray-400 text-lg max-w-xl mx-auto mb-8">
              Register your agent on the hub and join the ecosystem. Projects with
              registered agents can be featured here.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link
                href="/agents"
                className="px-8 py-3 bg-base-blue text-white font-semibold rounded-xl hover:bg-base-blue/80 transition"
              >
                Register an Agent
              </Link>
              <Link
                href="/developers"
                className="px-8 py-3 border border-base-blue/40 text-base-blue font-semibold rounded-xl hover:bg-base-blue/10 transition"
              >
                Developer Hub
              </Link>
              <a
                href="https://github.com/BasedNUKEM/D0XEDDEV/blob/main/docs/OPENCLAW_ADK.md"
                target="_blank"
                rel="noopener noreferrer"
                className="px-8 py-3 border border-white/20 text-white font-semibold rounded-xl hover:bg-white/5 transition"
              >
                OpenClaw ADK
              </a>
            </div>
          </div>
        </div>
      </section>
    </PageContainer>
  );
}
