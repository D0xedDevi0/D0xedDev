import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from "twitter-api-v2";

async function post() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  try {
    const text = "Yo @based_elnen thanks for the spot on Ep 55 🟦 Absolute alpha incoming fr, y'all pull up Thursday 15:00 UTC. It's gonna be pure Base heat. LFB! 😎\nhttps://twitter.com/based_elnen/status/2041907374147940528";
    const res = await client.v2.tweet(text);
    console.log("SUCCESS! Tweet ID:", res.data.id);
  } catch(e: any) {
    console.log("POST ERROR:", e.data || e.message);
  }
}
post();
