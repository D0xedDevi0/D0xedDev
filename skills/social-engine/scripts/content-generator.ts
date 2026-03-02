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

// ─── Types ────────────────────────────────────────────────────────────────────

export type ContentStyle = 'shitpost' | 'alpha' | 'scam-alert' | 'community';

export interface GeneratedContent {
  text: string;
  style: ContentStyle;
  topic: string;
  generatedAt: string;
}

// ─── Safety filter ────────────────────────────────────────────────────────────

const BLOCKED_PHRASES = [
  'buy now',
  'sell now',
  '100x guaranteed',
  'no risk',
  'guaranteed profit',
  'private key',
  'seed phrase',
];

function passesContentSafety(text: string): boolean {
  const lower = text.toLowerCase();
  return !BLOCKED_PHRASES.some((phrase) => lower.includes(phrase));
}

// ─── Content generation ───────────────────────────────────────────────────────

/**
 * Generate a tweet for a given topic and style.
 * Returns null if content safety filters reject the output.
 */
export async function generateTweet(
  topic: string,
  style: ContentStyle,
): Promise<GeneratedContent | null> {
  const systemPrompt = loadPersonaSystemPrompt();
  const userPrompt = generateTweetPrompt(topic, style);

  const response = await callLlmWithFallback([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ], {
    temperature: 0.85,
    maxTokens: 150,
  });

  const text = response.text.trim();

  if (!passesContentSafety(text)) {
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
  const userPrompt = generateReplyPrompt(originalTweet, context);

  const response = await callLlmWithFallback([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ], {
    temperature: 0.8,
    maxTokens: 100,
  });

  const text = response.text.trim();

  if (!passesContentSafety(text)) {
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

  const tweets = response.text
    .split('---')
    .map((t) => t.trim())
    .filter((t) => t.length > 0)
    .filter(passesContentSafety)
    .map((t) => (t.length > 280 ? t.slice(0, 277) + '...' : t));

  return tweets.slice(0, tweetCount);
}
