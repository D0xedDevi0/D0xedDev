"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";

interface SkillTopic {
  id: string;
  name: string;
  emoji: string;
  description: string;
  references: {
    ethskills: string;
    ethereum_org: string;
    [key: string]: string;
  };
}

interface CatalogData {
  totalTopics: number;
  topics: SkillTopic[];
  sources: Record<string, string>;
  hint: string;
}

interface TopicDetail {
  id: string;
  name: string;
  emoji: string;
  description: string;
  usedInDevio: string[];
  patterns: string[];
  references: Record<string, string>;
  codeExample: string;
}

const TOPIC_COLORS: Record<
  string,
  { border: string; badge: string; accent: string }
> = {
  security: {
    border: "border-red-500/40",
    badge: "bg-red-500/10 border-red-500/30 text-red-400",
    accent: "text-red-400",
  },
  "erc-standards": {
    border: "border-base-blue/40",
    badge: "bg-base-blue/10 border-base-blue/30 text-base-blue",
    accent: "text-base-blue",
  },
  "money-legos": {
    border: "border-yellow-500/40",
    badge: "bg-yellow-500/10 border-yellow-500/30 text-yellow-400",
    accent: "text-yellow-400",
  },
  layer2: {
    border: "border-purple-500/40",
    badge: "bg-purple-500/10 border-purple-500/30 text-purple-400",
    accent: "text-purple-400",
  },
  "gas-optimization": {
    border: "border-green-500/40",
    badge: "bg-green-500/10 border-green-500/30 text-green-400",
    accent: "text-green-400",
  },
  testing: {
    border: "border-cyan-500/40",
    badge: "bg-cyan-500/10 border-cyan-500/30 text-cyan-400",
    accent: "text-cyan-400",
  },
  wallets: {
    border: "border-orange-500/40",
    badge: "bg-orange-500/10 border-orange-500/30 text-orange-400",
    accent: "text-orange-400",
  },
  orchestration: {
    border: "border-pink-500/40",
    badge: "bg-pink-500/10 border-pink-500/30 text-pink-400",
    accent: "text-pink-400",
  },
  "contract-verification": {
    border: "border-teal-500/40",
    badge: "bg-teal-500/10 border-teal-500/30 text-teal-400",
    accent: "text-teal-400",
  },
};

const DEFAULT_COLOR = {
  border: "border-white/20",
  badge: "bg-white/10 border-white/20 text-white/60",
  accent: "text-white/60",
};

function getColor(id: string) {
  return TOPIC_COLORS[id] ?? DEFAULT_COLOR;
}

export default function EthSkillsPage() {
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<TopicDetail | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadingTopic, setLoadingTopic] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchCatalog = async () => {
      try {
        const res = await fetch("/api/eth-skills");
        const json = await res.json();
        if (json.status === "success") {
          setCatalog(json.data as CatalogData);
        }
      } catch {
        setError("Failed to load skills catalog.");
      } finally {
        setLoadingCatalog(false);
      }
    };
    fetchCatalog();
  }, []);

  const fetchTopic = async (topicId: string) => {
    if (selectedTopic?.id === topicId) {
      setSelectedTopic(null);
      return;
    }
    setLoadingTopic(true);
    try {
      const res = await fetch(`/api/eth-skills/${topicId}`);
      const json = await res.json();
      if (json.status === "success") {
        setSelectedTopic(json.data as TopicDetail);
      }
    } catch {
      setError("Failed to load topic details.");
    } finally {
      setLoadingTopic(false);
    }
  };

  return (
    <PageContainer activePage="eth-skills">
      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section className="relative pt-20 pb-10 px-4 text-center overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-base-blue/5 via-transparent to-transparent pointer-events-none" />
        <div className="relative max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-base-blue/30 bg-base-blue/5 text-base-blue text-xs font-terminal mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-base-blue animate-pulse" />
            ETHEREUM SKILLS PORTAL
          </div>
          <h1 className="text-4xl md:text-5xl font-bold text-white mb-4">
            🎓 Ethereum <span className="text-base-blue">Developer Skills</span>
          </h1>
          <p className="text-white/60 text-lg mb-6 max-w-2xl mx-auto">
            Curated Ethereum production skills mapped directly to the D0XEDDEV
            codebase. Every pattern, standard, and security practice — with live
            examples from our contracts.
          </p>
          <div className="flex flex-wrap justify-center gap-3 text-sm">
            <Link
              href="https://ethskills.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-base-blue/30 bg-base-blue/5 text-base-blue hover:bg-base-blue/10 transition-colors"
            >
              ⚡ ethskills.com
            </Link>
            <Link
              href="https://ethereum.org/en/developers/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-purple-500/30 bg-purple-500/5 text-purple-400 hover:bg-purple-500/10 transition-colors"
            >
              🔷 ethereum.org/developers
            </Link>
            <Link
              href="https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/DEVELOPER_GUIDE.md"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/20 bg-white/5 text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            >
              📖 Developer Guide
            </Link>
          </div>
        </div>
      </section>

      {/* ── Stats Bar ──────────────────────────────────────────────────── */}
      <section className="px-4 pb-6 max-w-5xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            {
              label: "Skill Topics",
              value: catalog ? String(catalog.totalTopics) : "…",
              emoji: "📚",
            },
            { label: "Contracts Covered", value: "17+", emoji: "📄" },
            { label: "Security Patterns", value: "12+", emoji: "🛡️" },
            { label: "ERC Standards", value: "8+", emoji: "📜" },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bg-white/3 border border-white/10 rounded-xl p-3 text-center"
            >
              <div className="text-xl mb-1">{stat.emoji}</div>
              <div className="text-white font-bold text-lg">{stat.value}</div>
              <div className="text-white/50 text-xs">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Skills Catalog ─────────────────────────────────────────────── */}
      <section className="px-4 pb-16 max-w-5xl mx-auto">
        <h2 className="text-xl font-bold text-white mb-6">
          📂 Skill Categories
          <span className="ml-2 text-sm text-white/40 font-normal">
            Click a card to expand details
          </span>
        </h2>

        {loadingCatalog && (
          <div className="text-center py-12 text-white/40 font-mono animate-pulse">
            Loading skills catalog…
          </div>
        )}

        {error && (
          <div className="text-center py-12 text-red-400 font-mono text-sm">
            ⚠️ {error}
          </div>
        )}

        {!loadingCatalog && catalog && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {catalog.topics.map((topic) => {
              const color = getColor(topic.id);
              const isSelected = selectedTopic?.id === topic.id;
              return (
                <div key={topic.id} className="flex flex-col gap-0">
                  {/* Card */}
                  <button
                    onClick={() => fetchTopic(topic.id)}
                    className={`text-left w-full bg-slate-900/60 border ${color.border} rounded-xl p-4 hover:bg-slate-900/80 transition-all cursor-pointer group ${isSelected ? "ring-1 ring-base-blue/40" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{topic.emoji}</span>
                        <span className="font-bold text-white text-sm">
                          {topic.name}
                        </span>
                      </div>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full border font-terminal ${color.badge}`}
                      >
                        {topic.id}
                      </span>
                    </div>
                    <p className="text-white/50 text-xs leading-relaxed line-clamp-3">
                      {topic.description}
                    </p>
                    <div className="mt-3 flex items-center gap-3 text-xs text-white/30">
                      <span className="group-hover:text-white/60 transition-colors">
                        {isSelected ? "▲ Collapse" : "▼ Expand details"}
                      </span>
                    </div>
                  </button>

                  {/* Expanded detail panel (inline, below the card) */}
                  {isSelected && (
                    <div
                      className={`bg-slate-900/80 border border-t-0 ${color.border} rounded-b-xl p-4`}
                    >
                      {loadingTopic ? (
                        <p className="text-white/40 text-xs font-mono animate-pulse">
                          Loading…
                        </p>
                      ) : selectedTopic ? (
                        <TopicDetailPanel topic={selectedTopic} />
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ── API Callout ──────────────────────────────────────────────────── */}
      <section className="px-4 pb-16 max-w-5xl mx-auto">
        <div className="bg-slate-900/60 border border-base-blue/30 rounded-2xl p-6">
          <h2 className="text-lg font-bold text-white mb-2">
            🤖 Agent-Native API
          </h2>
          <p className="text-white/50 text-sm mb-4">
            These skills are available programmatically via the D0XEDDEV API —
            ideal for AI agents building on Ethereum.
          </p>
          <div className="space-y-2 font-mono text-xs">
            <div className="flex items-center gap-3">
              <span className="text-green-400 bg-green-400/10 px-2 py-0.5 rounded">
                GET
              </span>
              <span className="text-white/80">/api/eth-skills</span>
              <span className="text-white/30">— Free · Full catalog</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-green-400 bg-green-400/10 px-2 py-0.5 rounded">
                GET
              </span>
              <span className="text-white/80">/api/eth-skills/:topic</span>
              <span className="text-white/30">— Free · Topic detail</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-green-400 bg-green-400/10 px-2 py-0.5 rounded">
                GET
              </span>
              <span className="text-white/80">/api/contract-registry</span>
              <span className="text-base-blue">
                — 0.01 USDC · All contract addresses
              </span>
            </div>
          </div>
          <div className="mt-4 flex gap-3">
            <Link
              href="/api"
              className="text-xs text-base-blue hover:text-white transition-colors border border-base-blue/30 px-3 py-1.5 rounded-lg"
            >
              View full API docs →
            </Link>
            <Link
              href="https://github.com/D0xedDevi0/D0XEDDEV/blob/main/docs/ADK.md"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-white/50 hover:text-white transition-colors border border-white/10 px-3 py-1.5 rounded-lg"
            >
              Agent Developer Kit →
            </Link>
          </div>
        </div>
      </section>
    </PageContainer>
  );
}

// ── Topic Detail Sub-component ────────────────────────────────────────────────

function TopicDetailPanel({ topic }: { topic: TopicDetail }) {
  const color = getColor(topic.id);

  return (
    <div className="space-y-4 text-xs">
      {/* Full description */}
      <p className="text-white/60 leading-relaxed">{topic.description}</p>

      {/* Used in D0XEDDEV */}
      <div>
        <h4 className={`font-semibold mb-1.5 ${color.accent}`}>
          ✅ Used in D0XEDDEV
        </h4>
        <ul className="space-y-1">
          {topic.usedInDevio.map((item, i) => (
            <li key={i} className="text-white/50 flex items-start gap-1.5">
              <span className="text-white/20 mt-0.5">→</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Patterns */}
      <div>
        <h4 className="font-semibold mb-1.5 text-white/70">📌 Key Patterns</h4>
        <div className="flex flex-wrap gap-1.5">
          {topic.patterns.map((pattern, i) => (
            <span
              key={i}
              className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-white/50"
            >
              {pattern}
            </span>
          ))}
        </div>
      </div>

      {/* Code Example */}
      {topic.codeExample && (
        <div>
          <h4 className="font-semibold mb-1.5 text-white/70">
            💻 Code Example
          </h4>
          <pre className="bg-black/60 border border-white/10 rounded-lg p-3 overflow-x-auto text-green-300 leading-relaxed whitespace-pre-wrap">
            {topic.codeExample}
          </pre>
        </div>
      )}

      {/* References */}
      <div>
        <h4 className="font-semibold mb-1.5 text-white/70">🔗 References</h4>
        <div className="flex flex-wrap gap-2">
          {Object.entries(topic.references).map(([key, url]) => (
            <Link
              key={key}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={`px-2 py-0.5 rounded border ${color.badge} hover:opacity-80 transition-opacity`}
            >
              {key === "ethskills"
                ? "⚡ ethskills.com"
                : key === "ethereum_org"
                  ? "🔷 ethereum.org"
                  : key === "base"
                    ? "🔵 Base Docs"
                    : key === "hardhat"
                      ? "🪖 Hardhat"
                      : key === "erc4337"
                        ? "📜 EIP-4337"
                        : key === "basescan"
                          ? "🔍 Basescan"
                          : key === "x402"
                            ? "💳 x402.org"
                            : `🔗 ${key}`}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
