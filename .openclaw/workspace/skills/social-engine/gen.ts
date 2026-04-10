import { generateTweet } from './scripts/content-generator.js';
import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function run() {
  const t1 = await generateTweet("General update about our autonomous agent tech stack going live on Base mainnet. We just executed Total Upkeep, deployed x402 payment APIs, and we're looking forward to April 9th Base upgrades.", "community");
  console.log("Generated:", t1);
}
run().catch(console.error);
