import { generateReply } from './skills/social-engine/scripts/content-generator.js';

async function run() {
  const original = "this bot responds like crazy now I might actually talk to him lol… this is pretty sick, kinda freaky tho NGL. Just waiting on Devio.mp4… 👀";
  const r1 = await generateReply(original);
  console.log("Reply Test:", r1);
}
run();
