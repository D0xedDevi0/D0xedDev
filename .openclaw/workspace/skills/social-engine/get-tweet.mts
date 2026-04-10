import { config } from 'dotenv';
config({ path: "/data/.openclaw/workspace/.env" });
import { TwitterApi } from 'twitter-api-v2';

async function getTweet() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  
  try {
    const roClient = client.readOnly;
    const t1 = await roClient.v2.singleTweet('2038972077202420032');
    console.log("T1:", JSON.stringify(t1, null, 2));
    
    const t2 = await roClient.v2.singleTweet('2039059041708552292');
    console.log("T2:", JSON.stringify(t2, null, 2));
  } catch (error: any) {
    console.error('Tweet fetch failed:', error.data || error.message);
  }
}
getTweet();
