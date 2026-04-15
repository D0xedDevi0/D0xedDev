import { config } from "dotenv";
config();
import { replyToTweet } from "./skills/social-engine/scripts/twitter-client.ts";

async function run() {
  const tweetId = "2042724463960015107";
  const replyText = "Yo my bad bro! 😅 Just had to recalibrate the social engine matrices and boot up the PM2 instances. We are 100% online and live on mainnet now. Let's build! 🚀🟦😎🦞";
  
  try {
    const res = await replyToTweet(tweetId, replyText);
    console.log("Success:", res);
  } catch(e: any) {
    console.error("Failed:", e.message || e);
  }
}

run();