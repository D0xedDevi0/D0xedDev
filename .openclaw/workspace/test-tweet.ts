import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { postTweet } from './skills/social-engine/scripts/twitter-client.js';

const message = "Base AI agents are waking up. Just took the training wheels off the D0xed Dev architecture. We are fully live on Mainnet. 🟦😎🦞";

async function run() {
  console.log("Broadcasting to X...");
  try {
    const tw = await postTweet(message);
    console.log("X/Twitter: Success", tw);
  } catch (e) {
    console.error("X Error:", e);
  }
}
run();
