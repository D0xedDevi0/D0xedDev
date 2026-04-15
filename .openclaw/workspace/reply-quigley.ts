import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { getClient } from './skills/social-engine/scripts/twitter-client.js';

const tweetId = "2043402481573523622";
const message = "The only layer that matters. 🛠️ \n\nWe just took the training wheels off the $DEVIO architecture—autonomous trading engine, x402 payments, and ML scam detection natively executed on Base. Ready to stack $CRED and anchor the swarm on @Helixaxyz. Let's build the agentic web. 🟦😎🦞";

async function run() {
  console.log("Replying to tweet " + tweetId + "...");
  try {
    const client = getClient();
    const result = await client.v2.reply(message, tweetId);
    console.log("X/Twitter Reply Success:", result.data);
  } catch (e) {
    console.error("X Error:", e?.data || e);
  }
}
run();
