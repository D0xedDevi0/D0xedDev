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

  const tweet = `🟦😎 TRENCH ALPHA — 24h BASE SCAN

HEADLINES:
• B20 token standard went live July 8 — now seeing memecoin activity ($JERRY, $BRIAN cooling)
• Base stablecoin TVL: $4.7B+ (DefiLlama)
• SEC dismisses Coinbase enforcement case

AGENTIC FRONT:
• Helixa #5287 verified + ERC-8004 registered
• Agentic.Market launches on Coinbase
• Franklintempleton: AI agents = blockchain killer use case

$NFT narrative: ERC-8004 agents now own wallets, hold funds, execute tasks autonomously.

#Base #Agentic #Crypto #TrenchAlpha`;

  try {
    console.log('Posting trench digest...');
    const result = await rwClient.v2.tweet(tweet);
    console.log('Tweet posted!', result.data.id);
  } catch (error: any) {
    console.error('Tweet failed:', error.message);
  }
}

postTweet();