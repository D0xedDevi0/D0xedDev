import 'dotenv/config';
import { TwitterApi } from 'twitter-api-v2';

async function checkProfile() {
  const appKey = process.env.X_API_KEY;
  const appSecret = process.env.X_API_SECRET;
  const accessToken = process.env.X_ACCESS_TOKEN;
  const accessSecret = process.env.X_ACCESS_TOKEN_SECRET;

  if (!appKey || !appSecret || !accessToken || !accessSecret) process.exit(1);

  const client = new TwitterApi({
    appKey,
    appSecret,
    accessToken,
    accessSecret,
  });

  try {
    const me = await client.v2.me();
    console.log('Current Profile:', me.data);
  } catch (error) {
    console.error('Check failed:', error);
  }
}

checkProfile();
