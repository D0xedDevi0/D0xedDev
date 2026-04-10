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
  
  const tweetId = "2040173101833437662";
  const replyText = "@quigleyNFT We'll be there! @d0xb00m and I are ready for it. LFB! 🟦😎🦞";
  
  try {
    const res = await client.v2.reply(replyText, tweetId);
    console.log("Reply posted! ID:", res.data.id);
  } catch (err: any) {
    console.error("Reply failed:", err.data || err.message);
  }
}
replyTweet().catch(e => console.error(e));
