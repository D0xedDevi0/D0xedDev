"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";

interface ShowcaseProject {
  id: string;
  name: string;
  description: string;
  creator_wallet: string;
  capabilities: string[];
  revenue_usdc: number;
  github_url: string;
  live_url: string | null;
  created_at: string;
}

const ALL_CAPABILITIES = [
  "scam-analysis",
  "trading",
  "social-amplification",
  "token-screening",
  "analysis",
];

function truncateWallet(wallet: string): string {
  if (wallet.length <= 12) return wallet;
  return `${wallet.slice(0, 6)}...${wallet.slice(-4)}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function ShowcasePage() {
  const [projects, setProjects] = useState<ShowcaseProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    fetch("/api/showcase")
      .then((r) => r.json())
      .then((d) => {
        setProjects(d.projects ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const filtered = filter
    ? projects.filter((p) => p.capabilities.includes(filter))
    : projects;

  return (
    <PageContainer activePage="showcase">
      {/* Hero */}
      <section className="pt-32 pb-12 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              🌐 COMMUNITY SHOWCASE — ADK Forks
            </span>
          </div>
          <h1 className="text-4xl font-bold mb-4">
            Community{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Showcase
            </span>
          </h1>
          <p className="text-gray-400 text-lg max-w-2xl">
            Community-built forks of D0xedDev Agent Hub — real projects,
            earning real revenue on Base L2. 🦞💙
          </p>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="pb-8 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setFilter("")}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition ${
                filter === ""
                  ? "bg-base-blue text-white"
                  : "bg-black/50 border border-base-blue/20 text-gray-400 hover:border-base-blue/50"
              }`}
            >
              All
            </button>
            {ALL_CAPABILITIES.map((cap) => (
              <button
                key={cap}
                onClick={() => setFilter(cap)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition ${
                  filter === cap
                    ? "bg-base-blue text-white"
                    : "bg-black/50 border border-base-blue/20 text-gray-400 hover:border-base-blue/50"
                }`}
              >
                {cap}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Showcase Grid */}
      <section className="pb-20 px-4">
        <div className="max-w-6xl mx-auto">
          {loading ? (
            <div className="text-center py-20 text-gray-500">
              <div className="text-4xl mb-4 animate-pulse">🦞</div>
              <p>Loading showcase projects...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20 text-gray-500">
              <div className="text-4xl mb-4">🔍</div>
              <p>No projects found{filter ? ` with capability "${filter}"` : ""}.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((project) => (
                <div
                  key={project.id}
                  className="bg-black/50 border border-base-blue/20 rounded-2xl p-6 flex flex-col hover:border-base-blue/50 transition"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between mb-3">
                    <h3 className="text-lg font-bold text-white">
                      {project.name}
                    </h3>
                    <span className="text-green-400 font-bold text-sm whitespace-nowrap ml-2">
                      ${project.revenue_usdc.toFixed(2)}
                    </span>
                  </div>

                  {/* Description */}
                  <p className="text-gray-400 text-sm mb-4 flex-1">
                    {project.description}
                  </p>

                  {/* Capabilities */}
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {project.capabilities.map((cap) => (
                      <span
                        key={cap}
                        className="px-2 py-0.5 bg-base-blue/10 border border-base-blue/20 rounded text-xs text-base-blue font-medium"
                      >
                        {cap}
                      </span>
                    ))}
                  </div>

                  {/* Meta */}
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-4">
                    <span title={project.creator_wallet}>
                      👤 {truncateWallet(project.creator_wallet)}
                    </span>
                    <span>{formatDate(project.created_at)}</span>
                  </div>

                  {/* Links */}
                  <div className="flex gap-2">
                    <a
                      href={project.github_url}
                      target="_blank"
                      rel="noopener"
                      className="flex-1 text-center py-2 px-3 bg-black/50 border border-base-blue/20 hover:border-base-blue/50 text-gray-400 hover:text-white text-xs font-medium rounded-xl transition"
                    >
                      GitHub →
                    </a>
                    {project.live_url && (
                      <a
                        href={project.live_url}
                        target="_blank"
                        rel="noopener"
                        className="flex-1 text-center py-2 px-3 bg-base-blue/10 border border-base-blue/30 hover:border-base-blue/60 text-base-blue text-xs font-medium rounded-xl transition"
                      >
                        Live →
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Submit Your Fork CTA */}
      <section className="pb-28 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="bg-gradient-to-r from-base-blue/10 via-purple-500/10 to-base-blue/10 border border-base-blue/20 rounded-2xl p-8 text-center">
            <div className="text-4xl mb-4">🦞</div>
            <h2 className="text-2xl font-bold mb-3">
              Submit Your{" "}
              <span className="bg-gradient-base bg-clip-text text-transparent">
                Fork
              </span>
            </h2>
            <p className="text-gray-400 text-sm max-w-lg mx-auto mb-6">
              Built something on D0xedDev? Get it listed here. Open a GitHub
              issue with the &quot;showcase&quot; label and share your project with the
              community.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <a
                href="https://github.com/BasedNUKEM/D0XEDDEV/issues/new?labels=showcase&title=Showcase+Submission:+[Your+Project+Name]"
                target="_blank"
                rel="noopener"
                className="px-6 py-3 bg-base-blue hover:bg-base-blue/80 text-white font-bold rounded-xl transition glow-base"
              >
                Submit via GitHub Issues →
              </a>
              <Link
                href="/developers"
                className="px-6 py-3 bg-black/50 border border-base-blue/30 hover:border-base-blue/60 text-gray-300 font-semibold rounded-xl transition"
              >
                Developer Hub
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PageContainer>
  );
}
