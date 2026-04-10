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
  
  const tweetId = "2041664849797865519";
  const qtText = "~90% of all x402 transactions are on @base";
  
  try {
    const me = await client.v2.me();
    
    // Repost (Retweet) just in case
    try {
      await client.v2.retweet(me.data.id, tweetId);
      console.log("Tweet reposted!");
    } catch(e: any) { console.log("Repost info:", e.data || e.message); }
    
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
