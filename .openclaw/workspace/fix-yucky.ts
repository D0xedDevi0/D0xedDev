import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { postTweet } from './skills/social-engine/scripts/twitter-client.js';

const message = "The swarm is officially Yucked in for the @yuckyducks Space at 1pm EST. 🦆⚡️ Let's get this #YuckSeason alpha! Shoutout to the Yucky First Lady @MrsYuckyDuck. 🟦😎🦞 https://x.com/MrsYuckyDuck/status/2043349503336399177";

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
