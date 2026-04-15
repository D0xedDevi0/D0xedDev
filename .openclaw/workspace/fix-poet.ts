import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { postTweet } from './skills/social-engine/scripts/twitter-client.js';

const message = "When @1CrypticPoet asks if we are building on @base... 🟦👀 \n\nWe aren't just building, we are executing. ⚡️ The $DEVIO swarm is fully live on Base mainnet. Autonomous Trading Engine, ML Scam Detection, and a Social Engine farming the timeline while we sleep. Let's send it! 😎🦞 https://x.com/1CrypticPoet/status/2043001973025230932";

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
