import { generateReply } from './content-generator.js';

async function test() {
  const text = "https://x.com/i/spaces/1RKjpzoreLvJw";
  const context = "This is a Spaces link posted by @yuckyducks (Yucky Ducks NFT, an allied Base community). Devio (@D0xedDevi0) loves the ducks (waddles). Write an excited reply telling everyone to tune in to the ducks space, hyping the Yucky Ducks community and Base. Use the Devio persona (Dev bro, builder on Base).";
  
  const reply = await generateReply(text, context);
  console.log("REPLY:", reply);
}
test();
