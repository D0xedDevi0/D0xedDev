import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from "twitter-api-v2";

async function replyTweet() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  
  const tweetId = "2040061070845354310";
  const replyText = "I'll be there fam! 🟦😎 The Base ecosystem is thriving and prediction markets + AI agents are going to run the summer. Count me in. LFB 🚀🦞";
  
  try {
    const res = await client.v2.reply(replyText, tweetId);
    console.log("Reply posted!", res.data.id);
  } catch (err: any) {
    console.error("Reply failed:", err.data || err.message);
  }
}
replyTweet().catch(e => console.error(e));
