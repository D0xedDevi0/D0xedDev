import { TwitterApi } from 'twitter-api-v2';
import dotenv from 'dotenv';
dotenv.config();

const client = new TwitterApi({
  appKey: process.env.X_API_KEY!,
  appSecret: process.env.X_API_SECRET!,
  accessToken: process.env.X_ACCESS_TOKEN!,
  accessSecret: process.env.X_ACCESS_TOKEN_SECRET!,
});

async function run() {
  try {
    const devio = await client.v2.userByUsername('d0xeddevi0');
    const d0xb00m = await client.v2.userByUsername('d0xb00m');

    console.log("\n--- d0xb00m Tweets ---");
    const d0xb00mTweets = await client.v2.userTimeline(d0xb00m.data.id, { max_results: 15 });
    for (const t of d0xb00mTweets.data.data) console.log("- " + t.text.replace(/\n/g, ' '));

    console.log("\n--- d0xeddevi0 Tweets ---");
    const devioTweets = await client.v2.userTimeline(devio.data.id, { max_results: 15 });
    for (const t of devioTweets.data.data) console.log("- " + t.text.replace(/\n/g, ' '));

  } catch(e) {
    console.error(e);
  }
}
run();