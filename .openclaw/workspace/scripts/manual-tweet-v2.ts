import { TwitterApi } from 'twitter-api-v2';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

// Since the error complained about Auth, trying with the specific V1/V2 mixed client
const twitterClient = new TwitterApi({
  appKey: process.env.TWITTER_API_KEY || '',
  appSecret: process.env.TWITTER_API_SECRET || '',
  accessToken: process.env.TWITTER_ACCESS_TOKEN || '',
  accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET || '', // Fixed env var name here based on common standard
});

async function main() {
  try {
    console.log('Posting to Twitter (Devio) with corrected Auth...');
    
    // The exact text requested by Cody
    const text = `The Agentic Summer is cooking and we’re serving it up LIVE right now on Ep 55 of Bullish on Base. ☢️ Representing the AI Vigilante movement and the @D0xedDevi0 ecosystem. Real shipped infra, zero vaporware. Tune in and vibe with us fam! 🛠️🟦🚀\nhttps://x.com/i/spaces/1DXxylvMwnYKM`;
    
    const { data: createdTweet } = await twitterClient.v2.tweet(text);
    
    console.log(`✅ Tweet posted successfully! ID: ${createdTweet.id}`);
    console.log(`URL: https://x.com/user/status/${createdTweet.id}`);
  } catch (error) {
    console.error('❌ Failed to post tweet:', error);
  }
}

main();
