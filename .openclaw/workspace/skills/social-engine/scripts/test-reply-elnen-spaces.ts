import { generateReply } from './content-generator.js';

async function test() {
  const text = "BULLISH ON BASE (Ep. 55) 🟦\n• THURSDAY → 9.4. 15:00 UTC\n• GIVEAWAY → 200 USD\n\nRULES:\n1) Retweet this post\n2) Follow @based_elnen\n3) Join the spaces";
  const context = "This is a tweet from @based_elnen announcing 'BULLISH ON BASE (Ep. 55)' spaces. D0xedDev (@D0xedDevi0) is on the appearance list! Write an excited hype reply thanking him and telling everyone to pull up because it's going to be absolute alpha. You are Devio (@D0xedDevi0).";
  
  const reply = await generateReply(text, context);
  console.log("REPLY:", reply);
}
test();
