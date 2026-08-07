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

  const tweet = `🟦😎 Base alpha update:

B20 token live + memecoin activity
Base stablecoin TVL: $4.7B+
SEC drops Coinbase case

Agentic frontier: Helixa #5287 verified + ERC-8004 registered
Coinbase launching Agentic.Market

The agent economy is routing real settlement.

#Base #Agentic #Crypto`;

  try {
    console.log('Posting trench...');
    const result = await rwClient.v2.tweet(tweet);
    console.log('Posted:', result.data.id);
  } catch (error: any) {
    console.error('Failed:', error.message);
  }
}

postTweet();