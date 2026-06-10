import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import { StackDiagram } from "@/app/components/EthSkillsComponents";
import { USDC_BASE_ADDRESS } from "@/app/lib/constants";

const DOC_CATEGORIES = [
  {
    id: "getting-started",
    icon: "🚀",
    title: "Getting Started",
    description:
      "Set up your environment, connect to Base, and make your first API call.",
    color: "border-green-500/40 bg-green-500/5",
    textColor: "text-green-400",
    links: [
      {
        label: "Quick Start Guide",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/docs/ADK.md",
        external: true,
      },
      { label: "Register an Agent", href: "/agents/register" },
      {
        label: "Fund with USDC on Base",
        href: "/learn/quests/first-agent-base",
      },
      {
        label: "x402 Payment Tutorial",
        href: "/learn/quests/x402-payment-deep-dive",
      },
    ],
  },
  {
    id: "architecture",
    icon: "🏗️",
    title: "Architecture",
    description:
      "Understand the full D0xedDev stack: Next.js → Express x402 → Base L2 → ML Pipeline.",
    color: "border-base-blue/40 bg-base-blue/5",
    textColor: "text-base-blue",
    links: [
      {
        label: "Architecture Overview",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/docs/ARCHITECTURE.md",
        external: true,
      },
      { label: "Tech Stack Diagram", href: "#stack-diagram" },
      {
        label: "Monorepo Structure",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/docs/ARCHITECTURE.md#-directory-structure",
        external: true,
      },
      {
        label: "Environment Variables",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/.env.example",
        external: true,
      },
    ],
  },
  {
    id: "smart-contracts",
    icon: "📜",
    title: "Smart Contracts",
    description:
      "DEVIO.sol, DevioFlywheel.sol, governance, multisig vault, and the EthSkillsBadge NFT.",
    color: "border-purple-500/40 bg-purple-500/5",
    textColor: "text-purple-400",
    links: [
      {
        label: "DEVIO Token Contract",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/contracts/DEVIO.sol",
        external: true,
      },
      {
        label: "Flywheel Contract",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/contracts/DevioFlywheel.sol",
        external: true,
      },
      {
        label: "EthSkillsBadge NFT",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/contracts/EthSkillsBadge.sol",
        external: true,
      },
      {
        label: "Token Launch Quest",
        href: "/learn/quests/token-flywheel-mastery",
      },
    ],
  },
  {
    id: "agent-skills",
    icon: "🧩",
    title: "Agent Skills",
    description:
      "TypeScript skill modules: trading engine, social engine, scam detector, ethskills engine.",
    color: "border-yellow-500/40 bg-yellow-500/5",
    textColor: "text-yellow-400",
    links: [
      {
        label: "Skills Directory",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/tree/main/skills",
        external: true,
      },
      {
        label: "EthSkills Engine",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/tree/main/skills/ethskills-engine",
        external: true,
      },
      {
        label: "Scam Detector Skill",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/tree/main/skills/scam-detector",
        external: true,
      },
      {
        label: "Build Scam Detection Agent",
        href: "/learn/quests/scam-detection-agent",
      },
    ],
  },
  {
    id: "api-reference",
    icon: "⚡",
    title: "API Reference",
    description:
      "Full REST API reference for all x402-gated and free endpoints.",
    color: "border-cyan-500/40 bg-cyan-500/5",
    textColor: "text-cyan-400",
    links: [
      { label: "API Docs Page", href: "/api" },
      {
        label: "x402 Protocol Spec",
        href: "https://github.com/coinbase/x402",
        external: true,
      },
      { label: "Agent Registration API", href: "/api#agents" },
      {
        label: "x402 Deep Dive Quest",
        href: "/learn/quests/x402-payment-deep-dive",
      },
    ],
  },
  {
    id: "security",
    icon: "🛡️",
    title: "Security",
    description:
      "Solidity vulnerability patterns, audit resources, and the security framework.",
    color: "border-red-500/40 bg-red-500/5",
    textColor: "text-red-400",
    links: [
      {
        label: "Security Framework",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/tree/main/skills/security-framework",
        external: true,
      },
      {
        label: "Smart Contract Security Quest",
        href: "/learn/quests/smart-contract-security",
      },
      {
        label: "The Ethernaut",
        href: "https://ethernaut.openzeppelin.com",
        external: true,
      },
      {
        label: "Slither (Static Analysis)",
        href: "https://github.com/crytic/slither",
        external: true,
      },
    ],
  },
  {
    id: "deployment",
    icon: "🚢",
    title: "Deployment",
    description:
      "Deploy to Vercel (frontend), PM2 (backend), and Base Mainnet (contracts).",
    color: "border-orange-500/40 bg-orange-500/5",
    textColor: "text-orange-400",
    links: [
      {
        label: "Deployment Guide",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/docs/DEPLOYMENT.md",
        external: true,
      },
      {
        label: "Contract Deployments",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/tree/main/devio-contracts/deployments",
        external: true,
      },
      {
        label: "Hardhat Deploy Config",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/devio-contracts/hardhat.config.js",
        external: true,
      },
      {
        label: "Environment Setup",
        href: "https://github.com/BasedNUKEM/D0XEDDEV/blob/main/.env.example",
        external: true,
      },
    ],
  },
];

const QUICK_REFS = [
  { label: "Base Mainnet", value: "Chain ID: 8453", sub: "mainnet.base.org" },
  { label: "Base Sepolia", value: "Chain ID: 84532", sub: "sepolia.base.org" },
  {
    label: "USDC on Base",
    value: USDC_BASE_ADDRESS,
    sub: "6 decimals",
  },
  {
    label: "Solidity Version",
    value: "0.8.26",
    sub: "viaIR=true, evmVersion=cancun",
  },
];

export default function DocsPage() {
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
            Developer Docs
          </h1>
          <p className="text-[14px] text-white/50 max-w-2xl">
            Curated documentation portal for building on D0xedDev and Base L2.
            Inspired by the structure of{" "}
            <a
              href="https://ethereum.org/developers/docs"
              target="_blank"
              rel="noopener noreferrer"
              className="text-base-blue hover:underline"
            >
              ethereum.org/developers/docs
            </a>
            .
          </p>
        </div>

        {/* Quick Reference */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-12">
          {QUICK_REFS.map((ref) => (
            <div
              key={ref.label}
              className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-3"
            >
              <div className="text-[10px] text-white/30 uppercase tracking-wider mb-1">
                {ref.label}
              </div>
              <div className="text-[12px] font-mono font-bold text-base-blue break-all">
                {ref.value}
              </div>
              <div className="text-[11px] text-white/30 mt-0.5">{ref.sub}</div>
            </div>
          ))}
        </div>

        {/* Categories Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mb-16">
          {DOC_CATEGORIES.map((cat) => (
            <div key={cat.id} className={`rounded-xl border p-5 ${cat.color}`}>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-2xl">{cat.icon}</span>
                <h2 className={`text-[15px] font-bold ${cat.textColor}`}>
                  {cat.title}
                </h2>
              </div>
              <p className="text-[12px] text-white/40 mb-4 leading-relaxed">
                {cat.description}
              </p>
              <ul className="flex flex-col gap-1.5">
                {cat.links.map((link) => (
                  <li key={link.label}>
                    {link.external ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-[12px] text-white/60 hover:text-white transition-colors"
                      >
                        <span className="text-white/20">↗</span>
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        href={link.href}
                        className="flex items-center gap-1.5 text-[12px] text-white/60 hover:text-white transition-colors"
                      >
                        <span className="text-white/20">→</span>
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Stack Diagram */}
        <div id="stack-diagram" className="mb-16">
          <h2 className="text-2xl font-bold text-white mb-2">
            Interactive Stack Overview
          </h2>
          <p className="text-[13px] text-white/40 mb-6">
            How all the layers connect — from Next.js frontend to Base L2 smart
            contracts.
          </p>
          <StackDiagram />
        </div>

        {/* Ethereum.org Reference */}
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6">
          <h2 className="text-lg font-bold text-white mb-3">
            External References
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {[
              {
                label: "ethereum.org/developers",
                href: "https://ethereum.org/developers/",
                desc: "Core Ethereum developer portal",
              },
              {
                label: "Base Docs",
                href: "https://docs.base.org",
                desc: "Official Base L2 documentation",
              },
              {
                label: "OpenZeppelin Docs",
                href: "https://docs.openzeppelin.com/contracts",
                desc: "Audited contract library",
              },
              {
                label: "Hardhat Docs",
                href: "https://hardhat.org/docs",
                desc: "Solidity development environment",
              },
              {
                label: "ethers.js v6 Docs",
                href: "https://docs.ethers.org/v6",
                desc: "JavaScript Ethereum library",
              },
              {
                label: "Coinbase CDP Docs",
                href: "https://docs.cdp.coinbase.com",
                desc: "Coinbase Developer Platform",
              },
            ].map((ref) => (
              <a
                key={ref.label}
                href={ref.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col gap-0.5 p-3 rounded-lg border border-white/10 hover:border-base-blue/30 hover:bg-base-blue/5 transition-all"
              >
                <span className="text-[13px] font-semibold text-white/80">
                  {ref.label} ↗
                </span>
                <span className="text-[11px] text-white/30">{ref.desc}</span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
