import 'dotenv/config';
import { TwitterApi } from 'twitter-api-v2';

function assertLiveWriteApproved(): void {
  if (process.env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION') return;
  throw new Error('Live X/Twitter posting is locked. Required: SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION.');
}

async function postTweet() {
  const appKey = process.env.TWITTER_API_KEY, appSecret = process.env.TWITTER_API_SECRET;
  const accessToken = process.env.TWITTER_ACCESS_TOKEN, accessSecret = process.env.TWITTER_ACCESS_SECRET;
  if (!appKey || !appSecret || !accessToken || !accessSecret) {
    console.error('Missing TWITTER_ API keys.');
    process.exit(1);
  }
  assertLiveWriteApproved();
  const client = new TwitterApi({ appKey, appSecret, accessToken, accessSecret });
  const rwClient = client.readWrite;
  const text = `GM fam ☀️😎
The D0xedDev agent hub is live, cooking all night.

🟦 Base L2 infra: operational
🟦 Hermes ops pipeline shipped — live telemetry + failure alerts
🟦 Agents locked in, building through the noise

We build. 🚀 @base
NFA · DYOR`;
  console.log('UTF-16 units:', (Buffer.byteLength(text, 'utf16le') / 2));
  try {
    console.log('Posting morning update...');
    const result = await rwClient.v2.tweet(text);
    console.log('POSTED_ID=' + result.data.id);
    console.log('full_text_ok=true');
  } catch (error: any) {
    console.error('Tweet failed:', error.message || error);
    if (error.data) console.error('Error data:', JSON.stringify(error.data, null, 2));
    process.exit(1);
  }
}

postTweet();
