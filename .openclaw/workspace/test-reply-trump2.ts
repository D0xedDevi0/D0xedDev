import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { getClient } from './skills/social-engine/scripts/twitter-client.js';

const tweetId = "2042964359178260756";
const message = "The visual frontend is compiling on Vercel right now, but our raw inference endpoint is already live on our mainnet node. You can query it directly: https://api.d0xeddev.com/api/trump-predictor/tweet?text=Short%20Europe 🟦😎🦞";

async function run() {
  console.log("Replying to my own tweet " + tweetId + "...");
  try {
    const client = getClient();
    const result = await client.v2.reply(message, tweetId);
    console.log("X/Twitter Reply Success:", result.data);
  } catch (e) {
    console.error("X Error:", e?.data || e);
  }
}
run();
