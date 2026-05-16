"use client";

import Link from "next/link";

// ─── Difficulty Badge ───────────────────────────────────────────────────────

interface DifficultyBadgeProps {
  difficulty: "beginner" | "intermediate" | "advanced";
}

export function DifficultyBadge({ difficulty }: DifficultyBadgeProps) {
  const styles: Record<string, string> = {
    beginner: "bg-green-500/20 border border-green-500/40 text-green-400",
    intermediate:
      "bg-yellow-500/20 border border-yellow-500/40 text-yellow-400",
    advanced: "bg-red-500/20 border border-red-500/40 text-red-400",
  };
  const labels: Record<string, string> = {
    beginner: "Beginner",
    intermediate: "Intermediate",
    advanced: "Advanced",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider ${styles[difficulty]}`}
    >
      {labels[difficulty]}
    </span>
  );
}

// ─── Quest Card ─────────────────────────────────────────────────────────────

interface QuestCardProps {
  id: string;
  title: string;
  slug: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  estimatedMinutes: number;
  description: string;
  icon: string;
  tags: string[];
  completed?: boolean;
}

export function QuestCard({
  title,
  slug,
  difficulty,
  estimatedMinutes,
  description,
  icon,
  tags,
  completed = false,
}: QuestCardProps) {
  return (
    <Link
      href={`/learn/quests/${slug}`}
      className="group block rounded-xl border border-white/10 bg-white/[0.03] p-5 hover:border-base-blue/40 hover:bg-base-blue/5 transition-all duration-200"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-3xl">{icon}</span>
        <div className="flex flex-col items-end gap-1.5">
          <DifficultyBadge difficulty={difficulty} />
          {completed && (
            <span className="text-[11px] font-semibold text-green-400">
              ✓ Completed
            </span>
          )}
        </div>
      </div>
      <h3 className="mt-3 text-[15px] font-semibold text-white group-hover:text-base-blue transition-colors">
        {title}
      </h3>
      <p className="mt-1.5 text-[13px] text-white/50 leading-relaxed line-clamp-2">
        {description}
      </p>
      <div className="mt-4 flex items-center justify-between">
        <div className="flex flex-wrap gap-1">
          {tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="px-1.5 py-0.5 rounded text-[10px] bg-white/5 border border-white/10 text-white/40"
            >
              {tag}
            </span>
          ))}
        </div>
        <span className="text-[12px] text-white/30">⏱ {estimatedMinutes}m</span>
      </div>
    </Link>
  );
}

// ─── Tool Card ───────────────────────────────────────────────────────────────

const CATEGORY_COLORS: Record<string, string> = {
  framework: "bg-base-blue/20 border-base-blue/40 text-base-blue",
  testing: "bg-purple-500/20 border-purple-500/40 text-purple-400",
  wallet: "bg-yellow-500/20 border-yellow-500/40 text-yellow-400",
  "api-sdk": "bg-cyan-500/20 border-cyan-500/40 text-cyan-400",
  monitoring: "bg-orange-500/20 border-orange-500/40 text-orange-400",
  "ai-ml": "bg-pink-500/20 border-pink-500/40 text-pink-400",
  security: "bg-red-500/20 border-red-500/40 text-red-400",
};

const CATEGORY_LABELS: Record<string, string> = {
  framework: "Framework",
  testing: "Testing",
  wallet: "Wallet",
  "api-sdk": "API / SDK",
  monitoring: "Monitoring",
  "ai-ml": "AI / ML",
  security: "Security",
};

interface ToolCardProps {
  name: string;
  description: string;
  category: string;
  url: string;
  icon: string;
  tags: string[];
  baseL2Compatible: boolean;
}

export function ToolCard({
  name,
  description,
  category,
  url,
  icon,
  tags,
  baseL2Compatible,
}: ToolCardProps) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group block rounded-xl border border-white/10 bg-white/[0.03] p-5 hover:border-base-blue/40 hover:bg-base-blue/5 transition-all duration-200"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-2xl">{icon}</span>
        <div className="flex flex-col items-end gap-1.5">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${CATEGORY_COLORS[category] ?? "bg-white/10 border-white/20 text-white/60"}`}
          >
            {CATEGORY_LABELS[category] ?? category}
          </span>
          {baseL2Compatible && (
            <span className="text-[10px] text-blue-400 font-medium">
              ⬡ Base L2
            </span>
          )}
        </div>
      </div>
      <h3 className="mt-3 text-[15px] font-semibold text-white group-hover:text-base-blue transition-colors">
        {name}
      </h3>
      <p className="mt-1.5 text-[13px] text-white/50 leading-relaxed line-clamp-3">
        {description}
      </p>
      <div className="mt-3 flex flex-wrap gap-1">
        {tags.slice(0, 4).map((tag) => (
          <span
            key={tag}
            className="px-1.5 py-0.5 rounded text-[10px] bg-white/5 border border-white/10 text-white/40"
          >
            {tag}
          </span>
        ))}
      </div>
    </a>
  );
}

// ─── Step Progress ───────────────────────────────────────────────────────────

interface StepProgressProps {
  steps: Array<{ id: string; title: string }>;
  currentStep: number;
}

export function StepProgress({ steps, currentStep }: StepProgressProps) {
  return (
    <nav aria-label="Quest progress">
      <ol className="flex flex-col gap-1">
        {steps.map((step, index) => {
          const state =
            index < currentStep
              ? "done"
              : index === currentStep
                ? "active"
                : "upcoming";
          return (
            <li key={step.id} className="flex items-center gap-3">
              <span
                className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold border ${
                  state === "done"
                    ? "bg-green-500/30 border-green-500/60 text-green-400"
                    : state === "active"
                      ? "bg-base-blue/30 border-base-blue/60 text-base-blue"
                      : "bg-white/5 border-white/20 text-white/30"
                }`}
              >
                {state === "done" ? "✓" : index + 1}
              </span>
              <span
                className={`text-[13px] font-medium ${
                  state === "active"
                    ? "text-white"
                    : state === "done"
                      ? "text-white/60"
                      : "text-white/30"
                }`}
              >
                {step.title}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// ─── Code Playground ─────────────────────────────────────────────────────────

interface CodePlaygroundProps {
  code: string;
  language?: string;
  title?: string;
}

export function CodePlayground({
  code,
  language = "typescript",
  title,
}: CodePlaygroundProps) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // clipboard API not available
    }
  };

  return (
    <div className="rounded-xl border border-white/10 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 bg-white/[0.03]">
        <span className="text-[12px] text-white/40 font-mono">
          {title ?? language}
        </span>
        <button
          onClick={handleCopy}
          className="text-[11px] text-white/40 hover:text-white/70 transition-colors px-2 py-0.5 rounded border border-white/10 hover:border-white/20"
        >
          Copy
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-[13px] leading-relaxed bg-black/40">
        <code className={`language-${language} text-green-300/80 font-mono`}>
          {code}
        </code>
      </pre>
    </div>
  );
}

// ─── Stack Diagram ───────────────────────────────────────────────────────────

const STACK_LAYERS = [
  {
    label: "Frontend",
    tech: "Next.js 16 + React 19",
    sub: "App Router · Tailwind CSS · Vercel",
    color: "border-base-blue/50 bg-base-blue/10",
    textColor: "text-base-blue",
    icon: "🖥️",
  },
  {
    label: "Payment Layer",
    tech: "x402 Protocol",
    sub: "USDC micropayments · Base Mainnet · CDP JWT",
    color: "border-yellow-500/50 bg-yellow-500/10",
    textColor: "text-yellow-400",
    icon: "💳",
  },
  {
    label: "API Backend",
    tech: "Express.js 5 (ESM)",
    sub: "Prisma ORM · PostgreSQL · Sentry",
    color: "border-purple-500/50 bg-purple-500/10",
    textColor: "text-purple-400",
    icon: "⚡",
  },
  {
    label: "Blockchain",
    tech: "Base L2 (OP Stack)",
    sub: "Solidity 0.8.26 · Hardhat · OpenZeppelin",
    color: "border-cyan-500/50 bg-cyan-500/10",
    textColor: "text-cyan-400",
    icon: "⬡",
  },
  {
    label: "ML Pipeline",
    tech: "Python 3.11 + LightGBM",
    sub: "scikit-learn · Flask inference server",
    color: "border-pink-500/50 bg-pink-500/10",
    textColor: "text-pink-400",
    icon: "🤖",
  },
  {
    label: "Agent Skills",
    tech: "TypeScript Skill Modules",
    sub: "Social · Trading · Scam Detection · EthSkills",
    color: "border-green-500/50 bg-green-500/10",
    textColor: "text-green-400",
    icon: "🧩",
  },
];

export function StackDiagram() {
  return (
    <div className="flex flex-col gap-2">
      {STACK_LAYERS.map((layer, i) => (
        <div key={layer.label} className="flex items-stretch gap-3">
          {/* connector */}
          <div className="flex flex-col items-center">
            <div
              className={`w-8 h-8 rounded-lg border flex items-center justify-center text-base flex-shrink-0 ${layer.color}`}
            >
              {layer.icon}
            </div>
            {i < STACK_LAYERS.length - 1 && (
              <div className="w-px flex-1 my-0.5 bg-white/10" />
            )}
          </div>
          <div
            className={`flex-1 rounded-lg border px-4 py-2.5 mb-1 ${layer.color}`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[13px] font-semibold ${layer.textColor}`}>
                {layer.tech}
              </span>
              <span className="text-[10px] text-white/30 uppercase tracking-wider">
                {layer.label}
              </span>
            </div>
            <p className="text-[12px] text-white/40 mt-0.5">{layer.sub}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
