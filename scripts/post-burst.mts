import 'dotenv/config';
import { TwitterApi } from 'twitter-api-v2';

function assertLiveWriteApproved(): void {
  if (process.env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION') return;
  throw new Error('Live X/Twitter posting is locked. Required: SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION.');
}

async function postTweet() {
  // Use TWITTER_* names (canonical) since that's what .env has
  const appKey = process.env.TWITTER_API_KEY;
  const appSecret = process.env.TWITTER_API_SECRET;
  const accessToken = process.env.TWITTER_ACCESS_TOKEN;
  const accessSecret = process.env.TWITTER_ACCESS_SECRET;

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

  const tweet = `🟦😎 D0xed Dev is live on Base.

Helixa #5287 verified + ERC-8004 registered. Cred: 56, Points: 390.

Agent ops: NEURAL_MESH, x402 payments, cost-optimized dev. 

DM the hub if you're building with agentic infrastructure.

#Base #Agentic #Helixa #DevIO`;

  try {
    console.log('Posting tweet...');
    const result = await rwClient.v2.tweet(tweet);
    console.log('Tweet posted!', result);
  } catch (error: any) {
    console.error('Tweet failed:', error);
    if (error.data) console.error('Error data:', JSON.stringify(error.data, null, 2));
  }
}

postTweet();