import {
  QUEST_REGISTRY,
  getQuestsByDifficulty,
  getQuestsByTag,
} from "../../lib/quest-registry.js";
import type { Quest } from "../../lib/quest-registry.js";

export interface UserProfile {
  /** Self-reported skill level */
  skillLevel: "beginner" | "intermediate" | "advanced";
  /** Topics the user is interested in */
  interests: string[];
  /** IDs of quests already completed */
  completedQuestIds: string[];
}

export interface QuestRecommendation {
  quest: Quest;
  reason: string;
  score: number;
}

/**
 * Returns a ranked list of quest recommendations for a given user profile.
 * Uses a simple scoring heuristic — in production this would call an LLM.
 */
export function recommendQuests(profile: UserProfile): QuestRecommendation[] {
  const { skillLevel, interests, completedQuestIds } = profile;

  // Filter out already completed quests
  const available = QUEST_REGISTRY.filter(
    (q) => !completedQuestIds.includes(q.id),
  );

  // Check prerequisites are met
  const eligible = available.filter((q) =>
    q.prerequisites.every((prereqId) => completedQuestIds.includes(prereqId)),
  );

  const recommendations: QuestRecommendation[] = eligible.map((quest) => {
    let score = 0;
    const reasons: string[] = [];

    // Difficulty match
    if (quest.difficulty === skillLevel) {
      score += 30;
      reasons.push(`matches your ${skillLevel} skill level`);
    } else if (
      skillLevel === "intermediate" &&
      quest.difficulty === "beginner"
    ) {
      score += 15;
      reasons.push("good warm-up for an intermediate developer");
    } else if (
      skillLevel === "advanced" &&
      quest.difficulty === "intermediate"
    ) {
      score += 10;
      reasons.push("reinforces intermediate fundamentals");
    }

    // Interest match
    const matchingTags = quest.tags.filter((tag) =>
      interests.some(
        (interest) =>
          tag.toLowerCase().includes(interest.toLowerCase()) ||
          interest.toLowerCase().includes(tag.toLowerCase()),
      ),
    );
    if (matchingTags.length > 0) {
      score += matchingTags.length * 15;
      reasons.push(
        `matches your interests: ${matchingTags.slice(0, 2).join(", ")}`,
      );
    }

    // Shorter quests get a small boost for beginners
    if (skillLevel === "beginner" && quest.estimatedMinutes <= 30) {
      score += 10;
      reasons.push("quick to complete");
    }

    return {
      quest,
      reason:
        reasons.length > 0
          ? reasons.join("; ")
          : "recommended for your profile",
      score,
    };
  });

  return recommendations.sort((a, b) => b.score - a.score).slice(0, 4);
}

/**
 * Returns quests grouped by difficulty appropriate for a skill level.
 */
export function getQuestsForSkillLevel(skillLevel: UserProfile["skillLevel"]): {
  current: Quest[];
  next: Quest[];
} {
  const current = getQuestsByDifficulty(skillLevel);
  const nextLevel =
    skillLevel === "beginner"
      ? "intermediate"
      : skillLevel === "intermediate"
        ? "advanced"
        : "advanced";
  const next = getQuestsByDifficulty(nextLevel).slice(0, 2);
  return { current, next };
}

/**
 * Finds quests related to a specific topic.
 */
export function findRelatedQuests(topic: string): Quest[] {
  return getQuestsByTag(topic.toLowerCase());
}
