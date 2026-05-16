"use client";

import { useState } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import { QUEST_REGISTRY } from "@/lib/quest-registry";
import type { Quest } from "@/lib/quest-registry";
import {
  QuestCard,
  DifficultyBadge,
} from "@/app/components/EthSkillsComponents";

type DifficultyFilter = "all" | Quest["difficulty"];

const DIFFICULTY_OPTIONS: { value: DifficultyFilter; label: string }[] = [
  { value: "all", label: "All Levels" },
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

export default function QuestsPage() {
  const [difficulty, setDifficulty] = useState<DifficultyFilter>("all");
  const [search, setSearch] = useState("");

  const filtered = QUEST_REGISTRY.filter((q) => {
    const matchesDiff = difficulty === "all" || q.difficulty === difficulty;
    const matchesSearch =
      search === "" ||
      q.title.toLowerCase().includes(search.toLowerCase()) ||
      q.description.toLowerCase().includes(search.toLowerCase()) ||
      q.tags.some((t) => t.includes(search.toLowerCase()));
    return matchesDiff && matchesSearch;
  });

  const beginnerCount = QUEST_REGISTRY.filter(
    (q) => q.difficulty === "beginner",
  ).length;
  const intermediateCount = QUEST_REGISTRY.filter(
    (q) => q.difficulty === "intermediate",
  ).length;
  const advancedCount = QUEST_REGISTRY.filter(
    (q) => q.difficulty === "advanced",
  ).length;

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
            Learning Quests
          </h1>
          <p className="text-[14px] text-white/50 max-w-2xl">
            Structured hands-on tracks to master building on Base L2 — from
            registering your first agent to auditing smart contracts.
          </p>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-3 mb-8">
          {[
            {
              label: "Beginner",
              count: beginnerCount,
              color: "text-green-400",
            },
            {
              label: "Intermediate",
              count: intermediateCount,
              color: "text-yellow-400",
            },
            { label: "Advanced", count: advancedCount, color: "text-red-400" },
          ].map(({ label, count, color }) => (
            <div
              key={label}
              className="rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-center"
            >
              <div className={`text-2xl font-black ${color}`}>{count}</div>
              <div className="text-[12px] text-white/40 mt-0.5">{label}</div>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 mb-8">
          <input
            type="search"
            placeholder="Search quests..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 px-3 py-2 rounded-lg border border-white/10 bg-white/[0.03] text-white text-[13px] placeholder:text-white/30 focus:outline-none focus:border-base-blue/50"
          />
          <div className="flex gap-1.5 flex-wrap">
            {DIFFICULTY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setDifficulty(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-all ${
                  difficulty === opt.value
                    ? "bg-base-blue/20 border-base-blue/50 text-base-blue"
                    : "border-white/10 text-white/50 hover:text-white hover:bg-white/5"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Quest Grid */}
        {filtered.length === 0 ? (
          <div className="text-center py-16 text-white/30">
            No quests match your filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((quest) => (
              <QuestCard key={quest.id} {...quest} />
            ))}
          </div>
        )}

        {/* All Quest Detail Previews */}
        <div className="mt-16 space-y-6">
          <h2 className="text-xl font-bold text-white">Quest Details</h2>
          {filtered.map((quest) => (
            <div
              key={quest.id}
              className="rounded-xl border border-white/10 bg-white/[0.02] p-6"
            >
              <div className="flex items-start gap-4">
                <span className="text-4xl flex-shrink-0">{quest.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <h3 className="text-[16px] font-bold text-white">
                      {quest.title}
                    </h3>
                    <DifficultyBadge difficulty={quest.difficulty} />
                    <span className="text-[12px] text-white/30">
                      ⏱ {quest.estimatedMinutes}m
                    </span>
                  </div>
                  <p className="text-[13px] text-white/50 mb-3">
                    {quest.longDescription}
                  </p>
                  {quest.prerequisites.length > 0 && (
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-[11px] text-white/30 uppercase tracking-wider">
                        Prerequisites:
                      </span>
                      {quest.prerequisites.map((prereqId) => {
                        const prereq = QUEST_REGISTRY.find(
                          (q) => q.id === prereqId,
                        );
                        return prereq ? (
                          <Link
                            key={prereqId}
                            href={`/learn/quests/${prereq.slug}`}
                            className="text-[11px] text-base-blue hover:underline"
                          >
                            {prereq.title}
                          </Link>
                        ) : null;
                      })}
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <div className="flex flex-wrap gap-1">
                      {quest.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 rounded text-[10px] bg-white/5 border border-white/10 text-white/40"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                  {quest.reward && (
                    <div className="mt-3 flex items-center gap-2">
                      <span className="text-[11px] text-yellow-400 font-semibold">
                        {"🏆 You'll earn:"}
                      </span>
                      <span className="text-[11px] text-white/50">
                        {quest.reward}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-5 border-t border-white/5 pt-4">
                <h4 className="text-[12px] font-semibold text-white/40 uppercase tracking-wider mb-3">
                  {quest.steps.length} Steps
                </h4>
                <ol className="flex flex-col gap-2">
                  {quest.steps.map((step, i) => (
                    <li key={step.id} className="flex items-start gap-3">
                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-white/5 border border-white/15 flex items-center justify-center text-[10px] text-white/40 font-bold mt-0.5">
                        {i + 1}
                      </span>
                      <div>
                        <span className="text-[13px] font-medium text-white/70">
                          {step.title}
                        </span>
                        {step.checkpoint && (
                          <div className="text-[11px] text-green-400/70 mt-0.5">
                            ✓ Checkpoint: {step.checkpoint}
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          ))}
        </div>
      </div>
    </PageContainer>
  );
}
