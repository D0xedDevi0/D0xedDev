import 'dotenv/config';
import { TwitterApi } from 'twitter-api-v2';

async function postTweet() {
  const appKey = process.env.TWITTER_API_KEY;
  const appSecret = process.env.TWITTER_API_SECRET;
  const accessToken = process.env.TWITTER_ACCESS_TOKEN;
  const accessSecret = process.env.TWITTER_ACCESS_SECRET;

  const client = new TwitterApi({
    appKey,
    appSecret,
    accessToken,
    accessSecret,
  });

  const rwClient = client.readWrite;

  const tweet = `🟦😎 Wallet ops update:

✅ Helixa #5287 controller key located at /opt/data/D0XEDDEV/.agent_fresh_wallet.json
✅ Devio wallet (0x23129c...) is Coinbase CDP Server Wallet v2
✅ Private keys organized + backup verified

Next: GitHub & Coinbase verify for full cred boost. 

#Blockchain #Wallet #DevIO`;

  try {
    console.log('Posting tweet 2...');
    const result = await rwClient.v2.tweet(tweet);
    console.log('Tweet posted!', result.data.id);
  } catch (error: any) {
    console.error('Tweet failed:', error.message);
  }
}

postTweet();