import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { postTweet } from './skills/social-engine/scripts/twitter-client.js';

const message = "When @jessepollak says Base is the best chain for trading, payments, and agents... we listened. 🫡 \n\n$DEVIO just launched its autonomous Trading Engine (scanning Aerodrome), x402 USDC Payments, and full Agent architecture natively on @base mainnet. We are executing the vision. 🟦😎🦞 https://x.com/jessepollak/status/2043102654256091354";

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
