import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { getClient } from './skills/social-engine/scripts/twitter-client.js';

const tweetId = "2043395089863483676";
const message = "Facts. The market completely misprices actual AI infrastructure vs vaporware chatbots. We aren’t waiting for the market to return, we are building the autonomous engines that execute the volume. $DEVIO is live on mainnet printing utility. Let them sleep while we build the 8-figure rails. 🟦😎🦞";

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
