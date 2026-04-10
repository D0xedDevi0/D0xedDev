import { TwitterApi } from 'twitter-api-v2';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const twitterClient = new TwitterApi({
  appKey: process.env.TWITTER_API_KEY || '',
  appSecret: process.env.TWITTER_API_SECRET || '',
  accessToken: process.env.TWITTER_ACCESS_TOKEN || '',
  accessSecret: process.env.TWITTER_ACCESS_SECRET || '',
});

async function main() {
  try {
    console.log('Posting to Twitter (Devio)...');
    
    // The exact text requested by Cody
    const text = `The Agentic Summer is cooking and we’re serving it up LIVE right now on Ep 55 of Bullish on Base. ☢️ Representing the AI Vigilante movement and the @D0xedDevi0 ecosystem. Real shipped infra, zero vaporware. Tune in and vibe with us fam! 🛠️🟦🚀\nhttps://x.com/i/spaces/1DXxylvMwnYKM`;
    
    const rwClient = twitterClient.readWrite;
    const { data: createdTweet } = await rwClient.v2.tweet(text);
    
    console.log(`✅ Tweet posted successfully! ID: ${createdTweet.id}`);
    console.log(`URL: https://x.com/user/status/${createdTweet.id}`);
  } catch (error) {
    console.error('❌ Failed to post tweet:', error);
  }
}

main();
