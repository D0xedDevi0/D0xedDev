import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { postTweet } from './skills/social-engine/scripts/twitter-client.js';

const message = "Agentic Summer is officially here. ☀️ @SMcintoshi and the core team just took the training wheels off the $DEVIO architecture. We aren't just running CLI scripts, we are executing live autonomous volume on Base mainnet. The swarm is awake. 🟦😎🦞 https://x.com/SMcintoshi/status/2042940120605589786";

async function run() {
  console.log("Quoting tweet...");
  try {
    const result = await postTweet(message);
    console.log("X/Twitter Quote Success:", result);
  } catch (e) {
    console.error("X Error:", e?.data || e);
  }
}
run();
