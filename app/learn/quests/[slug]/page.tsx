"use client";

import { useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { use } from "react";
import PageContainer from "@/app/components/PageContainer";
import { QUEST_REGISTRY } from "@/lib/quest-registry";
import {
  DifficultyBadge,
  StepProgress,
  CodePlayground,
} from "@/app/components/EthSkillsComponents";

interface Props {
  params: Promise<{ slug: string }>;
}

export default function QuestDetailPage({ params }: Props) {
  const { slug } = use(params);
  const quest = QUEST_REGISTRY.find((q) => q.slug === slug);
  if (!quest) notFound();

  const [currentStep, setCurrentStep] = useState(0);
  const step = quest.steps[currentStep];

  return (
    <PageContainer>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-32 pb-20">
        {/* Breadcrumb */}
        <nav className="mb-6 flex items-center gap-2 text-[12px] text-white/30">
          <Link href="/learn" className="hover:text-white/60 transition-colors">
            Learn
          </Link>
          <span>/</span>
          <Link
            href="/learn/quests"
            className="hover:text-white/60 transition-colors"
          >
            Quests
          </Link>
          <span>/</span>
          <span className="text-white/50">{quest.title}</span>
        </nav>

        {/* Quest Header */}
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-4xl">{quest.icon}</span>
            <DifficultyBadge difficulty={quest.difficulty} />
            <span className="text-[12px] text-white/30">
              ⏱ {quest.estimatedMinutes} min
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-[-0.03em] mb-4">
            {quest.title}
          </h1>
          <p className="text-[15px] text-white/60 leading-relaxed max-w-2xl">
            {quest.longDescription ?? quest.description}
          </p>

          {/* Tags */}
          <div className="flex flex-wrap gap-1.5 mt-4">
            {quest.tags.map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded text-[11px] bg-white/5 border border-white/10 text-white/40"
              >
                {tag}
              </span>
            ))}
          </div>

          {/* Prerequisites */}
          {quest.prerequisites.length > 0 && (
            <div className="mt-4 flex items-center gap-2 flex-wrap">
              <span className="text-[11px] text-white/30 uppercase tracking-wider">
                Prerequisites:
              </span>
              {quest.prerequisites.map((prereqId) => {
                const prereq = QUEST_REGISTRY.find((q) => q.id === prereqId);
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

          {/* Reward */}
          {quest.reward && (
            <div className="mt-4 flex items-start gap-2 p-3 rounded-lg border border-green-500/20 bg-green-500/5">
              <span className="text-green-400 text-[14px] mt-0.5">🏆</span>
              <p className="text-[13px] text-green-400/80">{quest.reward}</p>
            </div>
          )}
        </div>

        {/* Quest Content */}
        <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-8">
          {/* Step sidebar */}
          <aside className="md:sticky md:top-24 md:self-start">
            <h2 className="text-[11px] font-semibold text-white/30 uppercase tracking-wider mb-4">
              Quest Steps
            </h2>
            <StepProgress steps={quest.steps} currentStep={currentStep} />
          </aside>

          {/* Step content */}
          <div>
            {step && (
              <div key={step.id}>
                <h2 className="text-xl font-bold text-white mb-4">
                  Step {currentStep + 1}: {step.title}
                </h2>
                <p className="text-[14px] text-white/60 leading-relaxed mb-6">
                  {step.content}
                </p>

                {step.codeExample &&
                  (() => {
                    const lang = step.language ?? "typescript";
                    return (
                      <div className="mb-6">
                        <CodePlayground
                          code={step.codeExample}
                          language={lang}
                          title={`Step ${currentStep + 1} — ${lang}`}
                        />
                      </div>
                    );
                  })()}

                {step.checkpoint && (
                  <div className="mb-6 flex items-start gap-2 p-3 rounded-lg border border-base-blue/20 bg-base-blue/5">
                    <span className="text-base-blue text-[14px] mt-0.5">✓</span>
                    <div>
                      <p className="text-[11px] font-semibold text-base-blue uppercase tracking-wider mb-0.5">
                        Checkpoint
                      </p>
                      <p className="text-[13px] text-white/60">
                        {step.checkpoint}
                      </p>
                    </div>
                  </div>
                )}

                {/* Step navigation */}
                <div className="flex items-center justify-between pt-6 border-t border-white/10">
                  <button
                    onClick={() => setCurrentStep((s) => Math.max(0, s - 1))}
                    disabled={currentStep === 0}
                    className="px-4 py-2 rounded-lg border border-white/10 text-[13px] text-white/50 hover:text-white hover:bg-white/5 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    ← Previous
                  </button>
                  <span className="text-[12px] text-white/30">
                    {currentStep + 1} / {quest.steps.length}
                  </span>
                  {currentStep < quest.steps.length - 1 ? (
                    <button
                      onClick={() =>
                        setCurrentStep((s) =>
                          Math.min(quest.steps.length - 1, s + 1),
                        )
                      }
                      className="px-4 py-2 rounded-lg bg-base-blue/20 border border-base-blue/40 text-[13px] text-base-blue hover:bg-base-blue/30 transition-all"
                    >
                      Next →
                    </button>
                  ) : (
                    <Link
                      href="/learn/quests"
                      className="px-4 py-2 rounded-lg bg-green-500/20 border border-green-500/40 text-[13px] text-green-400 hover:bg-green-500/30 transition-all"
                    >
                      ✓ Complete
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
