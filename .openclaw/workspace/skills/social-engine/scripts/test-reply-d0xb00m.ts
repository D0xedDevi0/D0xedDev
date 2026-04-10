import { generateReply } from './content-generator.js';

async function test() {
  const text = "@d0xb00m @based_elnen @d0xb00m Fr fr bet, that AI vigilante + Doomsayer + waddles fusion hitting Ep 55 is pure Base culture fire. This is how we architect the meta on L2 fr fr 🟦 LFB!";
  const context = "User replied to Devio's earlier tweet. Be highly varied, don't just say 'fr fr'.";
  
  const reply = await generateReply(text, context);
  console.log("REPLY:", reply);
}
test();
