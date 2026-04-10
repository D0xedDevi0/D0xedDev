import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from "twitter-api-v2";

async function run() {
    const client = new TwitterApi({
        appKey: process.env.TWITTER_API_KEY!,
        appSecret: process.env.TWITTER_API_SECRET!,
        accessToken: process.env.TWITTER_ACCESS_TOKEN!,
        accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
    });

    try {
        const text = "Yo @lightsnack89, you asked, we shipped. Spun up the mfers hub just for you. cc0 energy only. Check it: https://basednukem.github.io/lightsnack-mfers/ 🟦😎🦞";
        const replyToId = "2040444167801970955";
        
        console.log(`Replying to ${replyToId}...`);
        const result = await client.v2.reply(text, replyToId);
        console.log("Success! Tweet ID:", result.data.id);
    } catch (e) {
        console.error("Error posting reply:", e);
    }
}

run();
