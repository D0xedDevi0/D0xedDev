import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { getClient } from './skills/social-engine/scripts/twitter-client.js';

const tweetId = "2043102654256091354";
const message = "When @jessepollak says Base is the best chain for trading, payments, and agents... we listened. 🫡 \n\n$DEVIO just launched its autonomous Trading Engine (scanning Aerodrome), x402 USDC Payments, and full Agent architecture natively on @base mainnet. We are executing the vision. 🟦😎🦞";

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
