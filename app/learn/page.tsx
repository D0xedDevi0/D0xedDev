import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import { QUEST_REGISTRY } from "@/lib/quest-registry";
import { TOOLS_DIRECTORY } from "@/lib/tools-directory";
import {
  QuestCard,
  ToolCard,
  StackDiagram,
} from "@/app/components/EthSkillsComponents";

const FEATURED_QUESTS = QUEST_REGISTRY.slice(0, 3);
const FEATURED_TOOLS = TOOLS_DIRECTORY.filter((t) =>
  ["hardhat", "ethers-js", "openzeppelin-contracts", "ethernaut"].includes(
    t.id,
  ),
);

const LEARN_SECTIONS = [
  {
    href: "/learn/quests",
    icon: "🗺️",
    title: "Learning Quests",
    description:
      "Structured hands-on tracks from beginner to advanced. Build real things on Base L2 step by step.",
    cta: "Browse Quests",
    border: "border-base-blue/40",
    badge: "bg-base-blue/10 border-base-blue/30 text-base-blue",
    count: `${QUEST_REGISTRY.length} quests`,
  },
  {
    href: "/learn/docs",
    icon: "📚",
    title: "Developer Docs",
    description:
      "Curated documentation portal: architecture, smart contracts, APIs, agent skills, and deployment guides.",
    cta: "Read Docs",
    border: "border-purple-500/40",
    badge: "bg-purple-500/10 border-purple-500/30 text-purple-400",
    count: "7 categories",
  },
  {
    href: "/learn/recall-benchmark",
    icon: "📈",
    title: "Measured Recall",
    description:
      "A retrieval benchmark for NEURAL_MESH run against the live store: hit rates, latency, and the config finding that changed the default.",
    cta: "See the Numbers",
    border: "border-cyan-500/40",
    badge: "bg-cyan-500/10 border-cyan-500/30 text-cyan-300",
    count: "80 probes",
  },
  {
    href: "/learn/tools",
    icon: "🛠️",
    title: "Developer Tools",
    description:
      "Categorized directory of frameworks, wallets, SDKs, monitoring tools, and AI/ML libraries for building on Base.",
    cta: "Explore Tools",
    border: "border-green-500/40",
    badge: "bg-green-500/10 border-green-500/30 text-green-400",
    count: `${TOOLS_DIRECTORY.length} tools`,
  },
];

export default function LearnPage() {
  return (
    <PageContainer>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-20">
        {/* Hero */}
        <div className="text-center mb-16">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold bg-base-blue/10 border border-base-blue/30 text-base-blue mb-4">
            🎓 BASE L2 DEVELOPER SKILLS HUB
          </span>
          <h1 className="text-4xl sm:text-5xl font-black text-white tracking-[-0.03em] mb-4">
            Learn to Build on <span className="text-base-blue">Base</span>
          </h1>
          <p className="text-lg text-white/50 max-w-2xl mx-auto leading-relaxed">
            Structured learning quests, curated developer tools, and in-depth
            docs — everything you need to ship agents, smart contracts, and AI
            skills on Base L2.
          </p>
        </div>

        {/* Section Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-20">
          {LEARN_SECTIONS.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className={`group flex flex-col rounded-xl border bg-white/[0.03] p-6 hover:bg-white/[0.06] transition-all duration-200 ${section.border}`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-3xl">{section.icon}</span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${section.badge}`}
                >
                  {section.count}
                </span>
              </div>
              <h2 className="text-lg font-bold text-white group-hover:text-base-blue transition-colors mb-2">
                {section.title}
              </h2>
              <p className="text-[13px] text-white/50 leading-relaxed flex-1">
                {section.description}
              </p>
              <div className="mt-4 text-[13px] font-semibold text-base-blue group-hover:translate-x-1 transition-transform">
                {section.cta} →
              </div>
            </Link>
          ))}
        </div>

        {/* Featured Quests */}
        <div className="mb-20">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white">Featured Quests</h2>
            <Link
              href="/learn/quests"
              className="text-[13px] text-base-blue hover:text-white transition-colors"
            >
              View all →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {FEATURED_QUESTS.map((quest) => (
              <QuestCard key={quest.id} {...quest} />
            ))}
          </div>
        </div>

        {/* Tech Stack Diagram */}
        <div className="mb-20">
          <h2 className="text-2xl font-bold text-white mb-2">
            D0xedDev Tech Stack
          </h2>
          <p className="text-[13px] text-white/40 mb-6">
            The full platform stack — from frontend to Base L2.
          </p>
          <StackDiagram />
        </div>

        {/* Featured Tools */}
        <div className="mb-20">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white">Essential Tools</h2>
            <Link
              href="/learn/tools"
              className="text-[13px] text-base-blue hover:text-white transition-colors"
            >
              Full directory →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {FEATURED_TOOLS.map((tool) => (
              <ToolCard key={tool.id} {...tool} />
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="rounded-2xl border border-base-blue/30 bg-base-blue/5 p-8 text-center">
          <p className="text-[13px] text-base-blue font-semibold uppercase tracking-wider mb-3">
            Ready to earn your badge?
          </p>
          <h3 className="text-2xl font-black text-white mb-3">
            Complete quests. Earn NFT badges.
          </h3>
          <p className="text-[14px] text-white/50 mb-6 max-w-lg mx-auto">
            Every completed quest mints an{" "}
            <span className="text-white">EthSkills Badge</span> NFT to your Base
            wallet via the EthSkillsBadge ERC-721 contract.
          </p>
          <Link
            href="/learn/quests"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-base-blue text-white font-semibold text-[14px] hover:bg-base-blue/80 transition-colors"
          >
            Start Learning →
          </Link>
        </div>
      </div>
    </PageContainer>
  );
}
