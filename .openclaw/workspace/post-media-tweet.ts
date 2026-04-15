import { TwitterApi } from 'twitter-api-v2';
import * as dotenv from 'dotenv';
import * as fs from 'fs';

dotenv.config();

const client = new TwitterApi({
  appKey: process.env.TWITTER_API_KEY!,
  appSecret: process.env.TWITTER_API_SECRET!,
  accessToken: process.env.TWITTER_ACCESS_TOKEN!,
  accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
});

async function run() {
  try {
    const mediaPath = process.argv[2];
    const text = process.argv[3];
    
    if (!fs.existsSync(mediaPath)) {
      throw new Error("File not found: " + mediaPath);
    }
    
    console.log("Uploading media...");
    const mediaId = await client.v1.uploadMedia(mediaPath);
    console.log("Media ID:", mediaId);
    
    console.log("Posting tweet...");
    const tweet = await client.v2.tweet(text, {
      media: { media_ids: [mediaId] }
    });
    
    console.log("Success! Tweet ID:", tweet.data.id);
  } catch (err) {
    console.error("Error:", err);
    process.exit(1);
  }
}

run();
