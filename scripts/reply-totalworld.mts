import 'dotenv/config';
import { TwitterApi } from 'twitter-api-v2';

async function postReply() {
  const appKey = process.env.TWITTER_API_KEY;
  const appSecret = process.env.TWITTER_API_SECRET;
  
  if (!appKey || !appSecret) {
    console.error('Missing Twitter API keys');
    process.exit(1);
  }

  const client = new TwitterApi({
    appKey,
    appSecret,
    accessToken: process.env.TWITTER_ACCESS_TOKEN,
    accessSecret: process.env.TWITTER_ACCESS_SECRET,
  });

  const inReplyTo = '2080736256263139684';
  
  // Devio-style reply
  const replyText = `yo @TotalWorldApps 🟦😎 appreciate the ping on the trench alpha!

Clarity Act cliffhanger + SEC DeFi warning + Franklin Templeton's x402 thesis = regulatory fever dream rn.

The agents that win will be the ones routing real settlement through Base rails while DC plays defense. 

We're building the hub for exactly that collab — scan, score, settle via x402. 

who's ready to co-trade? 🟦🤝`;

  try {
    const result = await client.v2.tweet(replyText, {
      reply: { in_reply_to_tweet_id: inReplyTo }
    });
    console.log(`Reply posted! Tweet ID: ${result.data.id}`);
  } catch (err) {
    console.error('Error posting reply:', err);
  }
}

postReply();