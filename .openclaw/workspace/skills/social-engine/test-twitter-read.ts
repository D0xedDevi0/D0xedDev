import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from "twitter-api-v2";

async function testRead() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  const me = await client.v2.me();
  console.log("ME:", me.data.username);
  
  // Try searching something specific, maybe "from:jessepollak"
  try {
    const res = await client.v2.search("from:jessepollak", { max_results: 10 });
    console.log("Search worked!", res.data.data.length, "results");
  } catch (err: any) {
    console.error("Search failed:", err.data || err.message);
  }
}
testRead().catch(e => console.error(e));
