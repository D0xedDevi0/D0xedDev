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
  const replyText = "Spitting pure facts fam 🗣️💯 The most based builders I know started with zero followers and an empty testnet wallet.\n\nWe're all just writing our genesis blocks. Room to grow = room to build. Keep leading the charge bro! 🟦🚀🦞";
  
  try {
    // Reply
    const replyRes = await client.v2.reply(replyText, tweetId);
    console.log("Reply posted! ID:", replyRes.data.id);
    
    // We also need to fetch our own ID to like
    const me = await client.v2.me();
    console.log("My User ID:", me.data.id);
    
    // Like
    await client.v2.like(me.data.id, tweetId);
    console.log("Tweet liked!");
    
    // Repost (Retweet)
    await client.v2.retweet(me.data.id, tweetId);
    console.log("Tweet reposted!");
    
  } catch (err: any) {
    console.error("Interaction failed:", err.data || err.message);
  }
}
interact().catch(e => console.error(e));
