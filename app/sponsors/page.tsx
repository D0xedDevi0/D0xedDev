import type { Metadata } from "next";
import Link from "next/link";
import DevioLogoMark from "@/app/components/DevioLogoMark";
import PageContainer from "@/app/components/PageContainer";
import SponsorsClient from "./SponsorsClient";

export const metadata: Metadata = {
  title: "Based Sponsorships | D0xedDev",
  description:
    "Apply for screened Base sponsorships, partner campaigns, and community token allocations on D0xedDev.",
};

const REVIEW_STANDARDS = [
  "No wallet approval asks or drain flows.",
  "No seed phrase / private key collection.",
  "No guaranteed-return or instant-profit language.",
  "No blind token pushes to farm wallets.",
  "Paid consideration never overrides safety review.",
  "Community-first projects beat mercenary extraction every time.",
];

const REVIEW_STATES = [
  {
    state: "submitted",
    meaning: "Received and waiting for deeper manual context.",
  },
  {
    state: "screening",
    meaning: "Passed basic intake filters; still under manual review.",
  },
  {
    state: "approved",
    meaning: "Cleared for possible collaboration terms; still not endorsement.",
  },
  {
    state: "rejected",
    meaning: "Blocked by safety, legitimacy, or fit concerns.",
  },
];

const REQUEST_TYPES = [
  "community-allocation",
  "sponsored-campaign",
  "partner-collab",
  "creator-seeding",
  "ecosystem-integration",
] as const;

export default function SponsorsPage() {
  return (
    <PageContainer activePage="sponsors">
      <section className="pt-32 pb-20 px-4">
        <div className="max-w-6xl mx-auto space-y-10">
          <DevioLogoMark variant="page" subtitle="screened sponsor lane" />
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full">
            <span className="text-base-blue text-sm font-semibold">
              🤝 SCREENED BASED SPONSORSHIPS
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-8 items-start">
            <div className="space-y-6">
              <div>
                <h1 className="text-5xl font-bold mb-4 leading-tight">
                  Based Sponsorships &{" "}
                  <span className="bg-gradient-base bg-clip-text text-transparent">
                    Community Allocations
                  </span>
                </h1>
                <p className="text-gray-400 text-lg max-w-2xl leading-relaxed">
                  We’re open to legit Based sponsorships, partner campaigns, and
                  community token allocations — but only through a screened
                  review lane. Every submission is checked for scam risk,
                  malicious behavior, liquidity structure, and ecosystem fit
                  before it gets any consideration.
                </p>
              </div>

              <div className="rounded-2xl border border-yellow-500/30 bg-yellow-500/5 p-5">
                <p className="text-yellow-300 font-semibold mb-2">
                  Review is not endorsement.
                </p>
                <p className="text-sm text-white/70 leading-relaxed">
                  Passing review only means a submission cleared our internal
                  safety and legitimacy filters. It does not guarantee approval,
                  promotion, listing, or token support.
                </p>
              </div>

              <div className="rounded-2xl border border-base-blue/20 bg-black/40 p-6">
                <h2 className="text-xl font-bold text-white mb-4">
                  Public review standards
                </h2>
                <ul className="space-y-3 text-sm text-white/70">
                  {REVIEW_STANDARDS.map((rule) => (
                    <li key={rule} className="flex gap-3">
                      <span className="text-base-blue">•</span>
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/40 p-6">
                <h2 className="text-xl font-bold text-white mb-4">
                  Review states
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {REVIEW_STATES.map(({ state, meaning }) => (
                    <div
                      key={state}
                      className="rounded-xl border border-white/10 bg-white/[0.02] p-4"
                    >
                      <div className="font-terminal text-xs uppercase tracking-[0.18em] text-base-blue">
                        {state}
                      </div>
                      <p className="mt-2 text-sm text-white/65">{meaning}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/40 p-6">
                <h2 className="text-xl font-bold text-white mb-4">
                  What you can apply for
                </h2>
                <div className="flex flex-wrap gap-2">
                  {REQUEST_TYPES.map((type) => (
                    <span
                      key={type}
                      className="px-3 py-1 rounded-full text-xs border border-base-blue/30 bg-base-blue/10 text-base-blue"
                    >
                      {type}
                    </span>
                  ))}
                </div>
                <div className="mt-5 text-sm text-white/60">
                  Need context first?{" "}
                  <Link
                    href="/developers"
                    className="text-base-blue hover:underline"
                  >
                    See the ecosystem builder lane
                  </Link>
                  .
                </div>
              </div>
            </div>

            <SponsorsClient requestTypes={REQUEST_TYPES} />
          </div>
        </div>
      </section>
    </PageContainer>
  );
}
