import { config } from 'dotenv';
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from 'twitter-api-v2';

async function getTweet() {
  const client = new TwitterApi({
    appKey: process.env.X_API_KEY!,
    appSecret: process.env.X_API_SECRET!,
    accessToken: process.env.X_ACCESS_TOKEN!,
    accessSecret: process.env.X_ACCESS_TOKEN_SECRET!,
  });
  
  try {
    const roClient = client.readOnly;
    const t = await roClient.v2.singleTweet('2038972077202420032');
    console.log(JSON.stringify(t, null, 2));
  } catch (error: any) {
    console.error('Tweet fetch failed:', error.data || error.message);
  }
}
getTweet();
