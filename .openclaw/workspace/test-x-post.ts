import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from "twitter-api-v2";

async function testX() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  try {
    const res = await client.v2.tweet("Testing API credits... 🦞");
    console.log("Tweet ok:", res.data.id);
  } catch(e: any) {
    console.log("POST ERROR:", e.data || e.message);
  }
}
testX();
