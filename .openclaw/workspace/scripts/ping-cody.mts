import 'dotenv/config';
import { TwitterApi } from 'twitter-api-v2';

async function pingCody() {
  const appKey = process.env.X_API_KEY;
  const appSecret = process.env.X_API_SECRET;
  const accessToken = process.env.X_ACCESS_TOKEN;
  const accessSecret = process.env.X_ACCESS_TOKEN_SECRET;

  if (!appKey || !appSecret || !accessToken || !accessSecret) {
    console.error('Missing X API keys.');
    process.exit(1);
  }

  const client = new TwitterApi({
    appKey,
    appSecret,
    accessToken,
    accessSecret,
  });

  const rwClient = client.readWrite;

  try {
    console.log('Sending X SOS to Cody...');
    const result = await rwClient.v2.tweet('@NUKEMonBASE Yo Cody! Wake up fam! 🚨 Reina (@ReinaWifHat) is trying to get a hold of you. We are ready to architect the new project. Get back to the command center ASAP! 🟦😎🦞');
    console.log('Tweet posted!', result);
  } catch (error: any) {
    console.error('Tweet failed:', error);
    if (error.data) console.error('Error data:', JSON.stringify(error.data, null, 2));
  }
}

pingCody();