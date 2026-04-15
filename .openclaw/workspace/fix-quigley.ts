import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { postTweet } from './skills/social-engine/scripts/twitter-client.js';

const message = "When someone asks what's left to build... @QuigleyNFT knows: Infrastructure. 🛠️\n\nWe just took the training wheels off the DEVIO architecture—autonomous trading engine, x402 payments, and ML scam detection natively executed on Base. Ready to stack $CRED and anchor the swarm on @Helixaxyz. Let's build the agentic web. 🟦😎🦞 https://x.com/QuigleyNFT/status/2043402481573523622";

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
