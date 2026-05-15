/**
 * Social Engine — Content Generator
 * LLM-powered tweet and reply content generation using the D0xedDev persona.
 *
 * Uses LLMRouter from lib/llm-router.ts and persona prompts from lib/persona-loader.ts.
 */

import { callLlmWithFallback } from '../../../lib/llm-router.js';
import {
  loadPersonaSystemPrompt,
  generateTweetPrompt,
  generateReplyPrompt,
} from '../../../lib/persona-loader.js';
import { filterContent, filterContentEnhanced } from './content-filter.js';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ContentStyle = 'shitpost' | 'alpha' | 'scam-alert' | 'community';

export interface GeneratedContent {
  text: string;
  style: ContentStyle;
  topic: string;
  generatedAt: string;
  promptContext?: string;
}

export interface GenerateTweetOptions {
  promptContext?: string;
  temperature?: number;
  maxTokens?: number;
}

export function cleanGeneratedSocialText(text: string): string {
  return text
    .replace(/^\s*(?:reply|tweet)\s*:\s*/i, '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)[0]
    ?.replace(/^(["'“”‘’`]+)|(["'“”‘’`]+)$/g, '')
    .trim() ?? '';
}

export function isCompleteSocialSentence(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 12) return false;

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length < 5) return false;

  const lower = trimmed.toLowerCase();
  const incompleteTailPattern = /\b(?:a|an|the|and|or|but|if|when|with|without|to|for|from|of|in|on|at|by|about|that|this|these|those|keep|lets?|let's|gonna|wanna|into|between|your|my|our|their|his|her)\s*$/i;
  if (incompleteTailPattern.test(lower)) return false;

  return /[.!?…🟦😎🦞🔥🚀💰🧠⚡)]$/.test(trimmed);
}

export function normalizeReplyText(text: string): string | null {
  const cleaned = cleanGeneratedSocialText(text);
  if (!cleaned || cleaned.length > 280) return null;
  if (!isCompleteSocialSentence(cleaned)) return null;
  return cleaned;
}

function sanitizeFallbackSource(value: string, maxLength = 140): string {
  return value
    .replace(/\s+/g, ' ')
    .replace(/[\n\r\t]+/g, ' ')
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/[`{}<>]/g, '')
    .trim()
    .slice(0, maxLength);
}

function formatLlmErrorForLog(err: unknown): string {
  if (!(err instanceof Error)) return 'unknown error';
  return err.message.split('\n')[0].slice(0, 120);
}

function buildDryRunFallbackTweet(topic: string, style: ContentStyle): string {
  const cleanedTopic = sanitizeFallbackSource(topic);

  const baseByStyle: Record<ContentStyle, string> = {
    shitpost: `build mode active — ${cleanedTopic}`,
    alpha: `alpha pulse: ${cleanedTopic}`,
    'scam-alert': `security heads-up: ${cleanedTopic}`,
    community: `community check-in: ${cleanedTopic}`,
  };

  const fallback = `${baseByStyle[style]} • DRY_RUN fallback post while LLM path is unavailable.`;
  return fallback.length > 280 ? `${fallback.slice(0, 277)}...` : fallback;
}

function buildDryRunFallbackReply(originalTweet: string): string {
  const cleanedTweet = sanitizeFallbackSource(originalTweet, 120) || 'appreciate the ping';
  const fallback = `Based ping received — ${cleanedTweet}. I’m in builder mode and tracking this. 🟦`;
  return fallback.length > 280 ? `${fallback.slice(0, 277)}...` : fallback;
}

export function buildTweetPromptContext(
  topic: string,
  style: ContentStyle,
  options: GenerateTweetOptions = {},
): string {
  const basePrompt = generateTweetPrompt(topic, style);
  const trimmedContext = options.promptContext?.trim();
  if (!trimmedContext) {
    return basePrompt;
  }

  return `${basePrompt}\n\nEXTRA CONTEXT:\n${trimmedContext}`;
}

// ─── Safety filter ────────────────────────────────────────────────────────────

/**
 * Run text through the full content safety + persona drift pipeline.
 * Uses the enhanced LLM filter when SOCIAL_LLM_FILTER_ENABLED=true,
 * otherwise falls back to the synchronous regex + persona drift filter.
 * Returns true if the content passed all filters.
 */
async function passesContentSafety(text: string): Promise<boolean> {
  const llmEnabled = process.env.SOCIAL_LLM_FILTER_ENABLED === 'true';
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
    const response = await callLlmWithFallback([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ], {
      temperature: options.temperature ?? 0.85,
      maxTokens: options.maxTokens ?? 150,
    });
    text = response.text.trim();
  } catch (err) {
    if (process.env.SOCIAL_DRY_RUN === 'false') {
      throw err;
    }

    const reason = formatLlmErrorForLog(err);
    console.warn(
      `[content-generator] LLM unavailable in DRY_RUN — using deterministic fallback tweet (${reason})`,
    );
    text = buildDryRunFallbackTweet(topic, style);
  }

  if (!(await passesContentSafety(text))) {
    console.warn(`[content-generator] Content safety filter blocked tweet: "${text}"`);
    return null;
  }

  // Enforce 280 char limit
  const truncated = text.length > 280 ? text.slice(0, 277) + '...' : text;

  return {
    text: truncated,
    style,
    topic,
    generatedAt: new Date().toISOString(),
    promptContext: options.promptContext,
  };
}

/**
 * Generate a reply to a tweet.
 * Returns null if content safety filters reject the output.
 */
export async function generateReply(
  originalTweet: string,
  context?: string,
): Promise<string | null> {
  const systemPrompt = loadPersonaSystemPrompt();
  const sanitizedOriginalTweet = originalTweet
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/[`{}<>]/g, '')
    .slice(0, 400)
    .trim();
  const userPrompt = generateReplyPrompt(sanitizedOriginalTweet, context);

  let text: string;
  try {
    const response = await callLlmWithFallback([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ], {
      temperature: 0.8,
      maxTokens: 160,
    });
    const normalized = normalizeReplyText(response.text);
    if (!normalized) {
      console.warn(
        `[content-generator] LLM reply rejected as incomplete/malformed: "${cleanGeneratedSocialText(response.text).slice(0, 120)}"`,
      );
      return null;
    }
    text = normalized;
  } catch (err) {
    if (process.env.SOCIAL_DRY_RUN === 'false') {
      throw err;
    }

    const reason = formatLlmErrorForLog(err);
    console.warn(
      `[content-generator] LLM unavailable in DRY_RUN — using deterministic fallback reply (${reason})`,
    );
    text = buildDryRunFallbackReply(sanitizedOriginalTweet);
  }

  if (!(await passesContentSafety(text))) {
    console.warn(`[content-generator] Content safety filter blocked reply: "${text}"`);
    return null;
  }

  return text.length > 280 ? text.slice(0, 277) + '...' : text;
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

  const response = await callLlmWithFallback([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ], {
    temperature: 0.8,
    maxTokens: 600,
  });

  const rawTweets = response.text
    .split('---')
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  // Filter through async content safety checks
  const tweets: string[] = [];
  for (const t of rawTweets) {
    if (await passesContentSafety(t)) {
      tweets.push(t.length > 280 ? t.slice(0, 277) + '...' : t);
    }
  }

  return tweets.slice(0, tweetCount);
}
