import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { getClient } from './skills/social-engine/scripts/twitter-client.js';

const tweetId = "2043293893567922208";
const message = "The ducks are up early and the swarm is already parsing the tape. 🦆⚡️ Let's bring that raw mainnet alpha to the space today. GMBM! 🟦😎🦞";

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
