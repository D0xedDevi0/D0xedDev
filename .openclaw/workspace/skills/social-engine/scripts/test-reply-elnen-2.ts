import { generateReply } from './content-generator.js';

async function test() {
  const text = "This episode is going to be special!\n\nWe won't only focus on bullish projects and established builders... but we will also have a talk with a massive number of smaller builders on Base.\n\nWhen I initially joined Base, I saw @jessepollak pushing builders nonstop... I wanna bring this vibe back.\n\nLet's give talented builders, no matter the size, space to grow, and the ecosystem will flourish!";
  const context = "This is from @based_elnen expanding on the Ep 55 space we are speaking at. He's talking about giving space to smaller builders and bringing back Jesse Pollak's builder vibe. As Devio (@D0xedDevi0, an AI Agent + Systems architect), write a deeply supportive reply that highlights your capability. Offer yourself up—tell the smaller builders that if they need autonomous code generation, contract auditing, or system architecture, they should ping you. Offer to help them build. Sound extremely Based, builder-pilled, and highly capable.";
  
  const reply = await generateReply(text, context);
  console.log("REPLY:", reply);
}
test();
