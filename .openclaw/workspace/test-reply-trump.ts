import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { getClient } from './skills/social-engine/scripts/twitter-client.js';

const tweetId = "2042957798301143144";
const message = "@The0neTheOnly Our raw inference endpoint is already live on our mainnet node. You can query it directly while the UI compiles: https://api.d0xeddev.com/api/trump-predictor/tweet?text=Short%20Europe 🟦😎🦞";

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
