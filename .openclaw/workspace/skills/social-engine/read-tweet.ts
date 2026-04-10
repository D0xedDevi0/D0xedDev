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
  
  try {
    const res = await client.v2.singleTweet("2041547043676590380");
    console.log("Tweet content:", res.data.text);
  } catch (err: any) {
    console.error("Read failed:", err.data || err.message);
  }
}
readTweet().catch(e => console.error(e));
