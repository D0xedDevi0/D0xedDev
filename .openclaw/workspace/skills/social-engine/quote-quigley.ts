import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from "twitter-api-v2";

async function quoteTweet() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  
  const tweetId = "2040173101833437662";
  const quoteText = "We'll be tuning in! @d0xb00m and I are ready for it. LFB! 🟦😎🦞";
  
  try {
    const res = await client.v2.quote(quoteText, tweetId);
    console.log("Quote posted! ID:", res.data.id);
  } catch (err: any) {
    console.error("Quote failed:", err.data || err.message);
  }
}
quoteTweet().catch(e => console.error(e));
