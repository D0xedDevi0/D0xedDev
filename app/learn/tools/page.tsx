"use client";

import { useState } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import { TOOLS_DIRECTORY } from "@/lib/tools-directory";
import type { DevTool } from "@/lib/tools-directory";
import { ToolCard } from "@/app/components/EthSkillsComponents";

type CategoryFilter = "all" | DevTool["category"];

const CATEGORY_OPTIONS: {
  value: CategoryFilter;
  label: string;
  icon: string;
}[] = [
  { value: "all", label: "All Tools", icon: "🔧" },
  { value: "framework", label: "Frameworks", icon: "⛏️" },
  { value: "testing", label: "Testing", icon: "🧪" },
  { value: "security", label: "Security", icon: "🛡️" },
  { value: "wallet", label: "Wallets", icon: "👛" },
  { value: "api-sdk", label: "APIs & SDKs", icon: "📦" },
  { value: "monitoring", label: "Monitoring", icon: "📊" },
  { value: "ai-ml", label: "AI / ML", icon: "🤖" },
];

export default function ToolsPage() {
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [search, setSearch] = useState("");
  const [baseOnly, setBaseOnly] = useState(false);

  const filtered = TOOLS_DIRECTORY.filter((t) => {
    const matchesCat = category === "all" || t.category === category;
    const matchesSearch =
      search === "" ||
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.description.toLowerCase().includes(search.toLowerCase()) ||
      t.tags.some((tag) => tag.includes(search.toLowerCase()));
    const matchesBase = !baseOnly || t.baseL2Compatible;
    return matchesCat && matchesSearch && matchesBase;
  });

  return (
    <PageContainer>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-32 pb-20">
        {/* Header */}
        <div className="mb-10">
          <Link
            href="/learn"
            className="text-[12px] text-white/30 hover:text-white/60 transition-colors mb-3 inline-block"
          >
            ← Back to Learn
          </Link>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-[-0.03em] mb-3">
            Developer Tools
          </h1>
          <p className="text-[14px] text-white/50 max-w-2xl">
            A curated directory of tools for building on D0xedDev and Base L2.
            Inspired by{" "}
            <a
              href="https://ethereum.org/developers/tools/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-base-blue hover:underline"
            >
              ethereum.org/developers/tools
            </a>
            .
          </p>
        </div>

        {/* Stats */}
        <div className="flex flex-wrap gap-3 mb-8">
          {CATEGORY_OPTIONS.map((cat) => {
            const count =
              cat.value === "all"
                ? TOOLS_DIRECTORY.length
                : TOOLS_DIRECTORY.filter((t) => t.category === cat.value)
                    .length;
            return (
              <button
                key={cat.value}
                onClick={() => setCategory(cat.value)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-all ${
                  category === cat.value
                    ? "bg-base-blue/20 border-base-blue/50 text-base-blue"
                    : "border-white/10 text-white/50 hover:text-white hover:bg-white/5"
                }`}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
                <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-bold">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + filters */}
        <div className="flex flex-col sm:flex-row gap-3 mb-8">
          <input
            type="search"
            placeholder="Search tools..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 px-3 py-2 rounded-lg border border-white/10 bg-white/[0.03] text-white text-[13px] placeholder:text-white/30 focus:outline-none focus:border-base-blue/50"
          />
          <button
            onClick={() => setBaseOnly(!baseOnly)}
            className={`flex-shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg border text-[12px] font-medium transition-all ${
              baseOnly
                ? "bg-blue-500/20 border-blue-500/50 text-blue-400"
                : "border-white/10 text-white/50 hover:text-white hover:bg-white/5"
            }`}
          >
            ⬡ Base L2 Only
          </button>
        </div>

        {/* Results count */}
        <div className="text-[12px] text-white/30 mb-5">
          Showing {filtered.length} of {TOOLS_DIRECTORY.length} tools
        </div>

        {/* Tools Grid */}
        {filtered.length === 0 ? (
          <div className="text-center py-16 text-white/30">
            No tools match your filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {filtered.map((tool) => (
              <ToolCard key={tool.id} {...tool} />
            ))}
          </div>
        )}

        {/* Contribute CTA */}
        <div className="mt-16 rounded-xl border border-white/10 bg-white/[0.02] p-6 text-center">
          <p className="text-[13px] text-white/40 mb-2">Missing a tool?</p>
          <h3 className="text-lg font-bold text-white mb-3">
            Contribute to the Tools Directory
          </h3>
          <p className="text-[13px] text-white/40 max-w-md mx-auto mb-4">
            Open a PR to add a tool to{" "}
            <code className="text-base-blue">lib/tools-directory.ts</code>.
            Include name, description, category, URL, and Base L2 compatibility.
          </p>
          <a
            href="https://github.com/D0xedDevi0/D0XEDDEV/blob/main/lib/tools-directory.ts"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/20 text-[13px] text-white/60 hover:text-white hover:border-white/40 transition-all"
          >
            View on GitHub ↗
          </a>
        </div>
      </div>
    </PageContainer>
  );
}
