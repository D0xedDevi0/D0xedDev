/**
 * EthSkills Engine — Agent Skill Entry Point
 *
 * A TypeScript agent skill that provides Ethereum/Base L2 development knowledge:
 * - Quest recommendations based on user skill level and interests
 * - Solidity code review for common anti-patterns
 * - Knowledge base lookups from the curated eth-knowledge-base.json
 *
 * Registerable as an agent capability in the D0xedDev agent registry.
 */

import { recommendQuests, getQuestsForSkillLevel } from "./quest-advisor.js";
import { reviewSolidityCode } from "./code-reviewer.js";
import knowledgeBase from "./data/eth-knowledge-base.json" assert { type: "json" };
import type { UserProfile } from "./quest-advisor.js";

export {
  recommendQuests,
  getQuestsForSkillLevel,
  findRelatedQuests,
} from "./quest-advisor.js";
export { reviewSolidityCode } from "./code-reviewer.js";

// ─── Skill Metadata ──────────────────────────────────────────────────────────

export const ETHSKILLS_SKILL_METADATA = {
  id: "ethskills-engine",
  name: "EthSkills Engine",
  version: "1.0.0",
  description:
    "Provides Ethereum/Base L2 development education: quest recommendations, Solidity code review, and knowledge base lookups.",
  capabilities: [
    "quest-recommendation",
    "solidity-code-review",
    "eth-knowledge-lookup",
    "base-l2-education",
  ],
  pricing_usdc: 0,
  author: "D0xedDev",
};

// ─── Knowledge Base Lookup ───────────────────────────────────────────────────

interface KnowledgeEntry {
  id: string;
  title: string;
  category: string;
  summary: string;
  keyFacts: string[];
  tags: string[];
}

/**
 * Search the knowledge base for entries matching a query.
 */
export function searchKnowledgeBase(query: string): KnowledgeEntry[] {
  const lower = query.toLowerCase();
  return (knowledgeBase.entries as KnowledgeEntry[]).filter(
    (entry) =>
      entry.title.toLowerCase().includes(lower) ||
      entry.summary.toLowerCase().includes(lower) ||
      entry.tags.some((tag) => tag.includes(lower)) ||
      entry.category.includes(lower),
  );
}

/**
 * Get a knowledge base entry by ID.
 */
export function getKnowledgeEntry(id: string): KnowledgeEntry | undefined {
  return (knowledgeBase.entries as KnowledgeEntry[]).find(
    (entry) => entry.id === id,
  );
}

// ─── Main Skill Handler ──────────────────────────────────────────────────────

export type SkillAction =
  | { type: "recommend_quests"; profile: UserProfile }
  | { type: "review_solidity"; code: string }
  | { type: "knowledge_lookup"; query: string }
  | { type: "quests_for_level"; skillLevel: UserProfile["skillLevel"] };

export interface SkillResponse {
  action: string;
  data: unknown;
  skill: string;
  version: string;
}

/**
 * Main skill entry point. Dispatches to sub-handlers based on action type.
 */
export function runEthSkillsSkill(action: SkillAction): SkillResponse {
  const base = {
    skill: ETHSKILLS_SKILL_METADATA.id,
    version: ETHSKILLS_SKILL_METADATA.version,
  };

  switch (action.type) {
    case "recommend_quests":
      return {
        ...base,
        action: "recommend_quests",
        data: recommendQuests(action.profile),
      };

    case "review_solidity":
      return {
        ...base,
        action: "review_solidity",
        data: reviewSolidityCode(action.code),
      };

    case "knowledge_lookup":
      return {
        ...base,
        action: "knowledge_lookup",
        data: searchKnowledgeBase(action.query),
      };

    case "quests_for_level":
      return {
        ...base,
        action: "quests_for_level",
        data: getQuestsForSkillLevel(action.skillLevel),
      };

    default: {
      const exhaustiveCheck: never = action;
      return {
        ...base,
        action: "unknown_action",
        data: {
          error: "Unsupported action type for ethskills-engine skill.",
          receivedType: (exhaustiveCheck as { type: string }).type,
        },
      };
    }
  }
}
