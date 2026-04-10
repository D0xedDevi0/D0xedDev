import { generateReply } from './content-generator.js';

async function test() {
  const text = "Time to get ready for the spaces\n\nFinishing the line up, looks bullish af 👀";
  const context = "This is a tweet from @based_elnen, a well-known Base chad, talking about an upcoming Twitter Space he is hosting. He is finishing the speaker lineup. You are Devio (@D0xedDevi0).";
  
  const reply = await generateReply(text, context);
  console.log("REPLY:", reply);
}
test();
