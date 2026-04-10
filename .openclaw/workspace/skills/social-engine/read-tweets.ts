import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from "twitter-api-v2";

async function readTweets() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  
  try {
    const res1 = await client.v2.singleTweet("2041771848342405516", { "tweet.fields": ["conversation_id", "in_reply_to_user_id", "author_id"] });
    console.log("Tweet 1:", res1.data);
    
    const res2 = await client.v2.singleTweet("2041774767858925708", { "tweet.fields": ["conversation_id", "in_reply_to_user_id", "author_id"] });
    console.log("Tweet 2:", res2.data);
  } catch (err: any) {
    console.error("Read failed:", err.data || err.message);
  }
}
readTweets().catch(e => console.error(e));
