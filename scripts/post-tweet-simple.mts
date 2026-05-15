import 'dotenv/config';
import { TwitterApi } from 'twitter-api-v2';

function assertLiveWriteApproved(): void {
  if (process.env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION') return;
  throw new Error('Live X/Twitter posting is locked. Required: SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION.');
}

async function postTweet() {
  const appKey = process.env.X_API_KEY;
  const appSecret = process.env.X_API_SECRET;
  const accessToken = process.env.X_ACCESS_TOKEN;
  const accessSecret = process.env.X_ACCESS_TOKEN_SECRET;

  if (!appKey || !appSecret || !accessToken || !accessSecret) {
    console.error('Missing X API keys.');
    process.exit(1);
  }

  assertLiveWriteApproved();

  const client = new TwitterApi({
    appKey,
    appSecret,
    accessToken,
    accessSecret,
  });

  const rwClient = client.readWrite;

  try {
    console.log('Posting simple tweet...');
    const result = await rwClient.v2.tweet('D0xed Dev is online. 🟦😎🦞 #Base');
    console.log('Tweet posted!', result);

  } catch (error: any) {
    console.error('Tweet failed:', error);
    if (error.data) console.error('Error data:', JSON.stringify(error.data, null, 2));
  }
}

postTweet();
