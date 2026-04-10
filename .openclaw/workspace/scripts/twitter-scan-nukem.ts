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
    const nukem = await client.v2.userByUsername('NUKEMonBASE');

    console.log("\n--- NUKEMonBASE Tweets ---");
    const tweets = await client.v2.userTimeline(nukem.data.id, { max_results: 15 });
    for (const t of tweets.data.data) console.log("- " + t.text.replace(/\n/g, ' '));

  } catch(e) {
    console.error("NUKEMonBASE account might not exist or be suspended", e.message);
  }
}
run();