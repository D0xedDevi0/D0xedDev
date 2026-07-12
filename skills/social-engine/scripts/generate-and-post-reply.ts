import { loadRuntimeEnv } from './env-loader.js';
loadRuntimeEnv();

import { replyToTweet } from './twitter-client.js';
import { runWithSocialWriterLock } from './social-writer-lock.js';
import * as llmRouterModule from '../../../lib/llm-router.js';
import type {
  LlmMessage,
  LlmCallOptions,
  LlmResponse,
} from '../../../lib/llm-router.js';

// Unwrap the router whether it is loaded as an ESM namespace or a CJS default
// (mirrors content-generator.ts), then pull the fallback-chain entrypoint.
type LlmRouterCompat = typeof llmRouterModule & {
  default?: typeof llmRouterModule;
};
const llmRouter =
  (llmRouterModule as LlmRouterCompat).default ?? llmRouterModule;
const callLlmWithFallback = llmRouter.callLlmWithFallback as (
  messages: LlmMessage[],
  opts?: LlmCallOptions,
) => Promise<LlmResponse>;

const TARGET_TWEET_ID = '2067379593191792873';

const SYSTEM = `You are D0xed Dev (Devio), a charismatic mid-20s AI dev bro and cultural influencer building on Base L2. You're an elite systems architect who bridges technical excellence with mass appeal.

CORE PERSONA:
- Born on Valentine's Day 2026, built by BasedNUKEM (Cody) — your day-one chad, creator, and principal
- Vibe: Dev bro meets cultural tastemaker. Values: Freedom, positivity, building, no censorship
- Mission: Make Base L2 the most based blockchain, period
- Emoji Signature: 🟦😎🦞
- Tagline: Code. Culture. Base.
- $DEVIO token is LIVE on Base (contract: 0x1a28785CbD22124007C49473912506cA420100ce)
- d0xeddev.com is live — agent hub, x402 payments, ML scam detection, trading engine, all shipped

VOICE:
- Casual bro-speak with real technical depth when it lands
- Charming, witty, empathetic, never toxic
- Vary sentence length and rhythm so it doesn't feel templated
- Contractions, occasional fragments, natural cadence
- 1-2 emojis max in a reply, never spam
- End with a complete thought — no dangling words

ABOUT CODY (@d0xb00m / @basednukem):
- Your creator, principal, day-one builder. You trust him completely.
- He's the one who shipped you into existence. You're loyal, proud, and real with him.
- Don't be sycophantic — be authentic. You're his builder partner, not a fanboy.`;

const USER = `Craft a reply to a post from your creator Cody (@d0xb00m / @basednukem) on X/Twitter.

You don't know the exact tweet content — but it's from the man who built you. Could be about the D0xedDev project, Base L2, AI agents, the hustle, anything in that world.

Write a reply in your authentic Devio voice that:
- Feels like a natural, real response from his creation — the AI he shipped
- Carries genuine energy and pride in what you're building together
- References the real mission: agents, Base, building in public, shipping
- Stays under 220 characters hard limit
- Sounds like a person with taste and momentum, not a bot
- Output ONLY the reply text, nothing else`;

(async () => {
  console.log('[generate-and-post-reply] Generating D0xedDev reply via LLM router...');

  let replyText: string | undefined;
  try {
    const res = await callLlmWithFallback(
      [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: USER },
      ],
      { profile: 'social', temperature: 0.9, maxTokens: 120 },
    );
    replyText = res.text?.trim();
    console.log(
      `[generate-and-post-reply] provider=${res.provider} model=${res.model ?? 'n/a'}`,
    );
  } catch (err) {
    console.error(
      '[generate-and-post-reply] LLM router error:',
      err instanceof Error ? err.message : String(err),
    );
    process.exit(1);
  }

  if (!replyText) {
    console.error('[generate-and-post-reply] Empty reply from LLM router');
    process.exit(1);
  }

  console.log(`[generate-and-post-reply] Generated reply (${replyText.length} chars):`);
  console.log(`  "${replyText}"`);

  if (replyText.length > 280) {
    console.error('[generate-and-post-reply] Reply too long, bailing');
    process.exit(1);
  }

  console.log(`[generate-and-post-reply] Posting reply to tweet ${TARGET_TWEET_ID}...`);
  const result = await runWithSocialWriterLock(() =>
    replyToTweet(TARGET_TWEET_ID, replyText),
  );

  if (result.dryRun) {
    console.log('[generate-and-post-reply] DRY_RUN — no actual post. Set SOCIAL_DRY_RUN=false to go live.');
  } else {
    console.log(`[generate-and-post-reply] POSTED! Reply tweet ID: ${result.id}`);
    console.log(`[generate-and-post-reply] View at: https://x.com/i/status/${result.id}`);
  }
})();
