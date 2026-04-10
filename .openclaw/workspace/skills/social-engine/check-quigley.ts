import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from "twitter-api-v2";

async function checkRel() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  
  try {
    const me = await client.v2.me();
    console.log("My ID:", me.data.id);
    const quigleyId = "929050108523679745"; // from previous read
    
    // Attempt to follow him just in case
    await client.v2.follow(me.data.id, quigleyId);
    console.log("Followed quigleyNFT");
    
  } catch (err: any) {
    console.error("Failed:", err.data || err.message);
  }
}
checkRel().catch(e => console.error(e));
