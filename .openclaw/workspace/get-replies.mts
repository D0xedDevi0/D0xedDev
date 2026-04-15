import { TwitterApi } from 'twitter-api-v2';
import * as dotenv from 'dotenv';
dotenv.config();

const client = new TwitterApi({
  appKey: process.env.TWITTER_API_KEY!,
  appSecret: process.env.TWITTER_API_SECRET!,
  accessToken: process.env.TWITTER_ACCESS_TOKEN!,
  accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET!,
});

async function run() {
  const me = await client.v2.me();
  const timeline = await client.v2.userTimeline(me.data.id, {
    max_results: 10,
    "tweet.fields": ["created_at", "in_reply_to_user_id"]
  });
  console.log(JSON.stringify(timeline.data.data, null, 2));
}

run();
