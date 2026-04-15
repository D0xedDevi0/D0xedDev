import { generateReply } from './skills/social-engine/scripts/content-generator.js';

async function run() {
  const r1 = await generateReply("Base is feeling so fast today, transactions are literally instant.");
  console.log("Reply 1 (Short/Agree):", r1);
  
  const r2 = await generateReply("Just deployed my first smart contract but I have no idea how to get liquidity for it.");
  console.log("Reply 2 (Medium/Helpful):", r2);
  
  const r3 = await generateReply("L2s are a scam, everything is going to Solana anyway.");
  console.log("Reply 3 (Disagreement/Dev-bro take):", r3);
}
run();
