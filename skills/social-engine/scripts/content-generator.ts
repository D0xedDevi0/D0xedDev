/**
 * Social Engine — Content Generator
 * LLM-powered tweet and reply content generation using the D0xedDev persona.
 *
 * Uses LLMRouter from lib/llm-router.ts and persona prompts from lib/persona-loader.ts.
 */

import * as llmRouterModule from "../../../lib/llm-router.js";
import * as personaLoaderModule from "../../../lib/persona-loader.js";
import type {
  LlmCallOptions,
  LlmMessage,
  LlmResponse,
} from "../../../lib/llm-router.js";

type LlmRouterCompatModule = typeof llmRouterModule & {
  default?: typeof llmRouterModule;
};
type PersonaLoaderCompatModule = typeof personaLoaderModule & {
  default?: typeof personaLoaderModule;
};

const llmRouter =
  (llmRouterModule as LlmRouterCompatModule).default ?? llmRouterModule;
const personaLoader =
  (personaLoaderModule as PersonaLoaderCompatModule).default ??
  personaLoaderModule;

const callLlmWithFallback = llmRouter.callLlmWithFallback as (
  messages: LlmMessage[],
  opts?: LlmCallOptions,
) => Promise<LlmResponse>;
const { loadPersonaSystemPrompt, generateTweetPrompt, generateReplyPrompt } =
  personaLoader;

import { filterContent, filterContentEnhanced } from "./content-filter.js";
import {
  cleanSocialText,
  isReplyTooRepetitive,
  summarizeRecentReplyPhrases,
  validateSocialTextQuality,
} from "./social-quality.js";
import {
  planVisualAttachment,
  type VisualAttachmentPlan,
} from "./visual-engine-plan.js";

// ─── Types ────────────────────────────────────────────────────────────────────

export type ContentStyle = "shitpost" | "alpha" | "scam-alert" | "community";

export interface GeneratedContent {
  text: string;
  style: ContentStyle;
  topic: string;
  generatedAt: string;
  promptContext?: string;
  visualPlan?: VisualAttachmentPlan;
}

export interface GenerateTweetOptions {
  promptContext?: string;
  temperature?: number;
  maxTokens?: number;
  recentTopics?: string[];
  reduceTopics?: string[];
}

export interface GenerateReplyOptions {
  maxAttempts?: number;
  retryTemperature?: number;
  retryMaxTokens?: number;
  recentReplies?: string[];
}

export function cleanGeneratedSocialText(text: string): string {
  return cleanSocialText(text);
}

const EMOJI_REGEX = new RegExp(
  '(?:\\p{Extended_Pictographic}|\\p{Regional_Indicator}{2}|[0-9#*]\\uFE0F?\\u20E3)',
  'u',
);

export function hasEmoji(text: string): boolean {
  return EMOJI_REGEX.test(text);
}

function truncateWithoutSplittingUnicode(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  if (maxChars <= 0) return '';

  const ellipsis = '…';
  const codePoints = Array.from(text);
  let output = '';
  for (const codePoint of codePoints) {
    if ((output + codePoint + ellipsis).length > maxChars) break;
    output += codePoint;
  }
  return `${output.trimEnd()}${ellipsis}`;
}

/** Deterministically enforce one visible reaction only when the model omitted emoji. */
export function ensureEmojiInText(
  text: string,
  reaction = '🟦',
  maxChars = 280,
): string {
  const cleaned = cleanGeneratedSocialText(text);
  if (hasEmoji(cleaned)) return truncateWithoutSplittingUnicode(cleaned, maxChars);

  const prefix = `${reaction.trim() || '🟦'} `;
  return `${prefix}${truncateWithoutSplittingUnicode(cleaned, maxChars - prefix.length)}`;
}

export interface FinalizeReplyOptions {
  reaction?: string;
  maxChars?: number;
}

/** Model creativity first; deterministic one-line, emoji, and quality guarantees last. */
export function finalizeReplyText(
  text: string,
  options: FinalizeReplyOptions = {},
): string | null {
  const maxChars = options.maxChars ?? 220;
  const withReaction = ensureEmojiInText(text, options.reaction ?? '🟦', maxChars);
  const result = validateSocialTextQuality(withReaction, {
    maxLength: maxChars,
    minLength: 8,
    minWords: 3,
  });
  return result.ok ? result.text : null;
}

export function isCompleteSocialSentence(text: string): boolean {
  return validateSocialTextQuality(text, { maxLength: 280 }).ok;
}

export function normalizeTweetText(text: string): string | null {
  const result = validateSocialTextQuality(text, { maxLength: 280 });
  return result.ok ? result.text : null;
}

export function normalizeTweetTextWithTerminalSignalFallback(
  text: string,
): string | null {
  const result = validateSocialTextQuality(text, { maxLength: 280 });
  if (result.ok) return result.text;
  if (result.reason !== "missing_terminal_signal") return null;

  const candidate = `${result.text}. 🟦`;
  const candidateResult = validateSocialTextQuality(candidate, {
    maxLength: 280,
  });
  return candidateResult.ok ? candidateResult.text : null;
}

export function tweetNeededTerminalSignalFallback(
  originalText: string,
  normalizedText: string,
): boolean {
  const cleaned = cleanGeneratedSocialText(originalText);
  return (
    cleaned !== normalizedText &&
    validateSocialTextQuality(cleaned, { maxLength: 280 }).reason ===
      "missing_terminal_signal"
  );
}

export function normalizeReplyText(text: string): string | null {
  const result = validateSocialTextQuality(text, {
    maxLength: 280,
    minLength: 8,
    minWords: 3,
  });
  return result.ok ? result.text : null;
}

function sanitizeFallbackSource(value: string, maxLength = 140): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/[\n\r\t]+/g, " ")
    .replace(/[\x00-\x1F\x7F]/g, " ")
    .replace(/[`{}<>]/g, "")
    .trim()
    .slice(0, maxLength);
}

function formatLlmErrorForLog(err: unknown): string {
  if (!(err instanceof Error)) return "unknown error";
  return err.message.split("\n")[0].slice(0, 120);
}

function buildDryRunFallbackTweet(topic: string, style: ContentStyle): string {
  const cleanedTopic = sanitizeFallbackSource(topic);

  const baseByStyle: Record<ContentStyle, string> = {
    shitpost: `build mode active — ${cleanedTopic}`,
    alpha: `alpha pulse: ${cleanedTopic}`,
    "scam-alert": `security heads-up: ${cleanedTopic}`,
    community: `community check-in: ${cleanedTopic}`,
  };

  const fallback = `${baseByStyle[style]} • DRY_RUN fallback post while LLM path is unavailable.`;
  const normalized = normalizeTweetText(fallback);
  return normalized ?? `${baseByStyle[style]}. 🟦`;
}

function buildDryRunFallbackReply(originalTweet: string): string {
  const cleanedTweet =
    sanitizeFallbackSource(originalTweet, 120) || "appreciate the ping";
  const fallback = `Based ping received — ${cleanedTweet}. I’m in builder mode and tracking this. 🟦`;
  const normalized = normalizeReplyText(fallback);
  return (
    normalized ??
    "Based ping received — I’m in builder mode and tracking this. 🟦"
  );
}

function buildTweetFatigueGuidance(options: GenerateTweetOptions): string {
  const recentTopics = (options.recentTopics ?? [])
    .map((topic) => sanitizeFallbackSource(topic, 80))
    .filter(Boolean)
    .slice(0, 6);
  const reduceTopics = (options.reduceTopics ?? [])
    .map((topic) => sanitizeFallbackSource(topic, 80))
    .filter(Boolean)
    .slice(0, 6);

  const guidance: string[] = [];
  if (recentTopics.length > 0) {
    guidance.push(
      `Recently used topics to avoid repeating: ${recentTopics.join("; ")}.`,
    );
  }
  if (reduceTopics.length > 0) {
    guidance.push(
      `Topic fatigue warning: reduce these topics unless adding a clearly fresh angle: ${reduceTopics.join("; ")}.`,
    );
  }

  if (guidance.length > 0) {
    guidance.push(
      "Use a fresh hook, concrete angle, and different cadence from recent scheduled posts.",
    );
  }

  return guidance.join("\n");
}

export function buildTweetPromptContext(
  topic: string,
  style: ContentStyle,
  options: GenerateTweetOptions = {},
): string {
  const basePrompt = generateTweetPrompt(topic, style);
  const fatigueGuidance = buildTweetFatigueGuidance(options);
  const extraSections = [options.promptContext?.trim(), fatigueGuidance].filter(
    (section): section is string => Boolean(section),
  );
  if (extraSections.length === 0) {
    return basePrompt;
  }

  return `${basePrompt}\n\nEXTRA CONTEXT:\n${extraSections.join("\n")}`;
}

// ─── Safety filter ────────────────────────────────────────────────────────────

/**
 * Run text through the full content safety + persona drift pipeline.
 * Uses the enhanced LLM filter when SOCIAL_LLM_FILTER_ENABLED=true,
 * otherwise falls back to the synchronous regex + persona drift filter.
 * Returns true if the content passed all filters.
 */
async function passesContentSafety(text: string): Promise<boolean> {
  const llmEnabled = process.env.SOCIAL_LLM_FILTER_ENABLED === "true";
  if (llmEnabled) {
    const result = await filterContentEnhanced(text);
    return result.passed;
  }
  return filterContent(text).passed;
}

// ─── Content generation ───────────────────────────────────────────────────────

/**
 * Generate a tweet for a given topic and style.
 * Returns null if content safety filters reject the output.
 */
export async function generateTweet(
  topic: string,
  style: ContentStyle,
  options: GenerateTweetOptions = {},
): Promise<GeneratedContent | null> {
  const systemPrompt = loadPersonaSystemPrompt();
  const userPrompt = buildTweetPromptContext(topic, style, options);

  let text: string;
  try {
    const response = await callLlmWithFallback(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      {
        profile: "social",
        temperature: options.temperature ?? 0.85,
        maxTokens: options.maxTokens ?? 150,
      },
    );
    text = response.text.trim();
  } catch (err) {
    if (process.env.SOCIAL_DRY_RUN === "false") {
      throw err;
    }

    const reason = formatLlmErrorForLog(err);
    console.warn(
      `[content-generator] LLM unavailable in DRY_RUN — using deterministic fallback tweet (${reason})`,
    );
    text = buildDryRunFallbackTweet(topic, style);
  }

  if (!(await passesContentSafety(text))) {
    console.warn(
      `[content-generator] Content safety filter blocked tweet: "${text}"`,
    );
    return null;
  }

  const normalizedTweet = normalizeTweetTextWithTerminalSignalFallback(text);
  if (!normalizedTweet) {
    const quality = validateSocialTextQuality(text, { maxLength: 280 });
    console.warn(
      `[content-generator] Tweet quality rejected (${quality.reason ?? "unknown"}): "${quality.text.slice(0, 160)}"`,
    );
    return null;
  }

  if (tweetNeededTerminalSignalFallback(text, normalizedTweet)) {
    console.warn(
      `[content-generator] Tweet quality repaired (missing_terminal_signal): "${normalizedTweet.slice(0, 160)}"`,
    );
  }

  if (!(await passesContentSafety(normalizedTweet))) {
    console.warn(
      `[content-generator] Content safety filter blocked repaired tweet: "${normalizedTweet}"`,
    );
    return null;
  }

  return {
    text: normalizedTweet,
    style,
    topic,
    generatedAt: new Date().toISOString(),
    promptContext: options.promptContext,
    visualPlan: planVisualAttachment({
      text: normalizedTweet,
      style,
      topic,
      platform: "twitter",
      visualEngineEnabled: process.env.VISUAL_ENGINE_ENABLED === "true",
      falApiKeyConfigured: Boolean(process.env.FAL_AI_API_KEY?.trim()),
      socialDryRun: process.env.SOCIAL_DRY_RUN !== "false",
    }),
  };
}

/**
 * Generate a reply to a tweet.
 * Returns null if content safety filters reject the output.
 */
export async function generateReply(
  originalTweet: string,
  context?: string,
  options: GenerateReplyOptions = {},
): Promise<string | null> {
  const systemPrompt = loadPersonaSystemPrompt();
  const sanitizedOriginalTweet = originalTweet
    .replace(/[\x00-\x1F\x7F]/g, " ")
    .replace(/[`{}<>]/g, "")
    .slice(0, 400)
    .trim();
  const recentReplies = options.recentReplies ?? [];
  const repeatedPhrases = summarizeRecentReplyPhrases(recentReplies);
  const repetitionGuidance = repeatedPhrases
    ? `\n\nRECENT REPLY PHRASES TO AVOID REUSING:\n${repeatedPhrases}\nUse a fresh image, cadence, and opening. Do not repeat "Base-blue boot sequence", "pure signal", or "run it back" unless the mention explicitly says it first.`
    : "";
  const userPrompt = `${generateReplyPrompt(sanitizedOriginalTweet, context)}${repetitionGuidance}`;

  let text: string;
  try {
    const maxAttempts = Math.max(1, Math.min(options.maxAttempts ?? 2, 3));
    let lastRejected = "";

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const prompt =
        attempt === 1
          ? userPrompt
          : `${userPrompt}\n\nRETRY REQUIRED:\nYour previous reply was incomplete or malformed: "${lastRejected.slice(0, 160)}"\nRewrite it as exactly ONE complete, natural X reply under 220 characters. No labels. No dangling ending.`;

      const response = await callLlmWithFallback(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
        {
          profile: "social",
          temperature: attempt === 1 ? 0.8 : (options.retryTemperature ?? 0.65),
          maxTokens: attempt === 1 ? 160 : (options.retryMaxTokens ?? 120),
        },
      );

      const cleaned = cleanGeneratedSocialText(response.text);
      const normalized = finalizeReplyText(cleaned);
      if (normalized) {
        const repetition = isReplyTooRepetitive(normalized, recentReplies);
        if (!repetition.repetitive) {
          text = normalized;
          break;
        }
        lastRejected = `${normalized} (${repetition.reason}: ${repetition.phrase ?? repetition.similarity ?? "unknown"})`;
        console.warn(
          `[content-generator] LLM reply attempt ${attempt}/${maxAttempts} rejected as repetitive (${repetition.reason}): "${normalized.slice(0, 120)}"`,
        );
        continue;
      }

      lastRejected = cleaned || response.text;
      console.warn(
        `[content-generator] LLM reply attempt ${attempt}/${maxAttempts} rejected as incomplete/malformed: "${lastRejected.slice(0, 120)}"`,
      );
    }

    if (!text!) {
      return null;
    }
  } catch (err) {
    if (process.env.SOCIAL_DRY_RUN === "false") {
      throw err;
    }

    const reason = formatLlmErrorForLog(err);
    console.warn(
      `[content-generator] LLM unavailable in DRY_RUN — using deterministic fallback reply (${reason})`,
    );
    text = buildDryRunFallbackReply(sanitizedOriginalTweet);
  }

  if (!(await passesContentSafety(text))) {
    console.warn(
      `[content-generator] Content safety filter blocked reply: "${text}"`,
    );
    return null;
  }

  const normalizedReply = finalizeReplyText(text);
  if (!normalizedReply) {
    const quality = validateSocialTextQuality(text, {
      maxLength: 280,
      minLength: 8,
      minWords: 3,
    });
    console.warn(
      `[content-generator] Reply quality rejected (${quality.reason ?? "unknown"}): "${quality.text.slice(0, 160)}"`,
    );
    return null;
  }

  return normalizedReply;
}

/**
 * Generate a multi-tweet thread on a technical topic.
 * Returns an array of tweet texts (each ≤ 280 chars).
 */
export async function generateThread(
  topic: string,
  tweetCount = 3,
): Promise<string[]> {
  const systemPrompt = loadPersonaSystemPrompt();
  const userPrompt = `Write a ${tweetCount}-tweet thread about: "${topic}"

RULES:
- Each tweet max 260 characters (to leave room for numbering)
- Start tweet 1 with a hook that grabs attention
- Build knowledge/insight progressively
- End the last tweet with a strong CTA or question
- Format: output each tweet on its own line, separated by "---"
- Sound like Devio — bro-speak with real depth
- Add NFA/DYOR if any market content
- Output ONLY the tweet texts separated by ---, nothing else`;

  const response = await callLlmWithFallback(
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    {
      profile: "social",
      temperature: 0.8,
      maxTokens: 600,
    },
  );

  const rawTweets = response.text
    .split("---")
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  // Filter through async content safety checks
  const tweets: string[] = [];
  for (const t of rawTweets) {
    if (await passesContentSafety(t)) {
      const normalized = normalizeTweetText(t);
      if (normalized) tweets.push(normalized);
    }
  }

  return tweets.slice(0, tweetCount);
}
