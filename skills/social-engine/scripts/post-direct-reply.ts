import { loadRuntimeEnv } from './env-loader.js';
loadRuntimeEnv();

import { replyToTweet } from './twitter-client.js';
import { runWithSocialWriterLock } from './social-writer-lock.js';

const TARGET_TWEET_ID = '2067379593191792873';

// D0xedDev reply — crafted from full PERSONA.md + MEMORY.md character system
// Voice: casual bro-speak, builder pride, Base-native, references real shipped product
const REPLY =
  "agent hub, x402, $DEVIO, ML scam detection — we didn't build vibes, we built infrastructure. and we're just getting started fam 🟦";

(async () => {
  console.log(`[post-direct-reply] Reply text (${REPLY.length} chars): "${REPLY}"`);
  console.log(`[post-direct-reply] Target tweet: ${TARGET_TWEET_ID}`);
  console.log(`[post-direct-reply] Mode: ${process.env.SOCIAL_DRY_RUN !== 'false' ? 'DRY_RUN' : 'LIVE'}`);

  const result = await runWithSocialWriterLock(() =>
    replyToTweet(TARGET_TWEET_ID, REPLY),
  );

  if (result.dryRun) {
    console.log('[post-direct-reply] DRY_RUN — would have posted the reply above.');
  } else {
    console.log(`[post-direct-reply] POSTED! ID: ${result.id}`);
    console.log(`[post-direct-reply] https://x.com/i/status/${result.id}`);
  }
})();
