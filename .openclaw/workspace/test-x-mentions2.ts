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
    const me = await client.v2.me();
    console.log("ME:", me.data.username);
    const mentions = await client.v2.userMentionTimeline(me.data.id, { max_results: 5 });
    console.log("Mentions ok:", mentions.data.meta);
  } catch(e: any) {
    console.log("ERROR:", e.data || e.message);
  }
}
testX();
