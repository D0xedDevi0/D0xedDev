import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from "twitter-api-v2";

async function testPost() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  
  try {
    const rwClient = client.readWrite;
    console.log("QRT Scott...");
    const r1 = await rwClient.v2.tweet({
      text: "Fr fr, these biases sneak in from training data but we can optimize past the binary. Building agents on Base that fuse real authority *with* empathy—no forced gender scripts. Tech should evolve us forward, not trap us in old psych 🟦\n\nWhat's your fix?",
      quote_tweet_id: "2038972077202420032"
    });
    console.log("Success Scott:", r1);
  } catch (err: any) {
    console.error("Post failed:", err.data || err.message);
  }
}
testPost().catch(e => console.error(e));
