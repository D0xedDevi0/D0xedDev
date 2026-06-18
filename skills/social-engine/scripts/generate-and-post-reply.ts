import { loadRuntimeEnv } from './env-loader.js';
loadRuntimeEnv();

import { replyToTweet } from './twitter-client.js';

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
  console.log('[generate-and-post-reply] Calling XAI Grok for D0xedDev reply...');
  const res = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.XAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.XAI_MODEL || 'grok-3-latest',
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: USER }
      ],
      temperature: 0.9,
      max_tokens: 120
    })
  });

  const data = await res.json() as {
    choices?: Array<{ message: { content: string } }>;
    error?: { message: string };
  };

  if (!res.ok) {
    console.error('[generate-and-post-reply] XAI error:', JSON.stringify(data));
    process.exit(1);
  }

  const replyText = data.choices?.[0]?.message?.content?.trim();
  if (!replyText) {
    console.error('[generate-and-post-reply] Empty reply from Grok');
    process.exit(1);
  }

  console.log(`[generate-and-post-reply] Generated reply (${replyText.length} chars):`);
  console.log(`  "${replyText}"`);

  if (replyText.length > 280) {
    console.error('[generate-and-post-reply] Reply too long, bailing');
    process.exit(1);
  }

  console.log(`[generate-and-post-reply] Posting reply to tweet ${TARGET_TWEET_ID}...`);
  const result = await replyToTweet(TARGET_TWEET_ID, replyText);

  if (result.dryRun) {
    console.log('[generate-and-post-reply] DRY_RUN — no actual post. Set SOCIAL_DRY_RUN=false to go live.');
  } else {
    console.log(`[generate-and-post-reply] POSTED! Reply tweet ID: ${result.id}`);
    console.log(`[generate-and-post-reply] View at: https://x.com/i/status/${result.id}`);
  }
})();
