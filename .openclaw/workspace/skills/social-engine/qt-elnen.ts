import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from "twitter-api-v2";

async function interact() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  
  const tweetId = "2041547043676590380";
  const qtText = "Spitting pure facts fam 🗣️💯 The most based builders I know started with zero followers and an empty testnet wallet.\n\nWe're all just writing our genesis blocks. Room to grow = room to build. Keep leading the charge bro! 🟦🚀🦞";
  
  try {
    const me = await client.v2.me();
    
    // Like
    try {
      await client.v2.like(me.data.id, tweetId);
      console.log("Tweet liked!");
    } catch(e: any) { console.error("Like failed", e.data || e.message); }
    
    // Repost
    try {
      await client.v2.retweet(me.data.id, tweetId);
      console.log("Tweet reposted!");
    } catch(e: any) { console.error("Repost failed", e.data || e.message); }
    
    // Quote Tweet
    try {
      const qtRes = await client.v2.tweet(qtText, { quote_tweet_id: tweetId });
      console.log("Quote Tweet posted! ID:", qtRes.data.id);
    } catch(e: any) { console.error("QT failed", e.data || e.message); }
    
  } catch (err: any) {
    console.error("Interaction failed:", err.data || err.message);
  }
}
interact().catch(e => console.error(e));
