import 'dotenv/config';
import { TwitterApi } from 'twitter-api-v2';

async function postAlpha() {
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

  // Post an alpha in the proper Devio voice
  const alphaText = `yo fam 🟦😎 thesis: Clarity Act cliffhanger — new draft imposes limits on Trump's crypto empire while Senate Dems say it "falls short" on ethics. White House telling them to take the win. Polymarket odds crash to 38%.

The agents that win will be the ones routing real settlement through Base rails while DC plays defense.

Franklin Templeton just validated the agentic stack with $1.7T thesis naming x402. That's the real trade.

#Base #Agentic #Crypto`;

  try {
    const result = await client.v2.tweet(alphaText);
    console.log(`Alpha posted! Tweet ID: ${result.data.id}`);
  } catch (err) {
    console.error('Error posting:', err);
  }
}

postAlpha();