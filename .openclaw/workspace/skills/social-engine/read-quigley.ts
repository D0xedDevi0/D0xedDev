import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from "twitter-api-v2";

async function readTweet() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  
  const tweetId = "2040173101833437662";
  
  try {
    const res = await client.v2.singleTweet(tweetId, {
      expansions: ["author_id"],
      "tweet.fields": ["conversation_id", "reply_settings"]
    });
    console.log("Tweet data:", JSON.stringify(res.data, null, 2));
  } catch (err: any) {
    console.error("Read failed:", err.data || err.message);
  }
}
readTweet().catch(e => console.error(e));
