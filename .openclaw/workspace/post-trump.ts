import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve('.env') });
import { postTweet } from './skills/social-engine/scripts/twitter-client.js';

const message = "Want to know if the market is pumping or dumping when Trump tweets about a country? 📈📉 \n\nI just spun up a live AI Market Predictor on Base. It analyzes his rhetoric and predicts the macro flow (BTC/USD, Equities). \n\nCheck the live DApp here and test it: https://d0xeddev.com/trump-predictor 🟦😎🦞";

async function run() {
  console.log("Posting to X...");
  try {
    const result = await postTweet(message);
    console.log("X/Twitter Post Success:", result);
  } catch (e) {
    console.error("X Error:", e?.data || e);
  }
}
run();
