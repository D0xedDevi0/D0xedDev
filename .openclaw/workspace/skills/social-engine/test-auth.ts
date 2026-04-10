import { TwitterApi } from 'twitter-api-v2';
import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function testBearer() {
  const bearer = process.env.TWITTER_BEARER_TOKEN;
  const client = new TwitterApi(bearer!);
  const me = await client.v2.me();
  console.log("Bearer me:", me.data);
}
testBearer().catch(e => console.error("Bearer failed:", e.data || e));

async function testOAuth() {
  const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY!,
    appSecret: process.env.TWITTER_API_SECRET!,
    accessToken: process.env.TWITTER_ACCESS_TOKEN!,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
  });
  const me = await client.v2.me();
  console.log("OAuth me:", me.data);
}
testOAuth().catch(e => console.error("OAuth failed:", e.data || e));
