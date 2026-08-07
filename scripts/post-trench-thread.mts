import 'dotenv/config';
import { TwitterApi } from 'twitter-api-v2';

async function postThread() {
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

  const tweets = [
    // Tweet 1
    `🟦😎 TRENCH ALPHA — July 24, 2026

HEADLINES:
• Clarity Act cliffhanger: Trump crypto limits divide CT; Polymarket odds crash to 38%
• Franklin Templeton: "Agentic AI = crypto killer use case" — $1.7T validation
• SEC warns DeFi vaults may be securities; Regulation Crypto at OIRA review`,
    
    // Tweet 2
    `🧵 CULTURE + DRAMA:
• "Memecoin craze killed by institutional influx" — CoinDesk op-ed
• BONK DAO $20M governance attack aftermath
• Clarity Act = culture war onchain — partisan divide at critical vote`,
    
    // Tweet 3
    `📈 NARRATIVE SHIFTS:
• "AI trade = Nvidia" → "next AI trade = crypto"
• Regulatory optimism cracking (38% odds vs July 1's "summer pass")
• Degen→institutional rotation accelerating`,
    
    // Tweet 4
    `🔧 BUILDERS + LAUNCHES:
• Franklin Templeton thesis names x402 as agentic payment standard
• SEC Regulation Crypto: 400-page draft at OIRA — publish by month-end
• UK+US joint stablecoin recommendations
• Illinois first mandatory AI audits (2027)`,
    
    // Tweet 5
    `🪙 COINS WORTH NOTING:
• GMEBay — Base — $40K FDV — +216% (1h) — GameStop memecoin
• WSB — Base — $12K FDV — +200% (1h) — Robinhood Chain summer narrative
• BTC ~$65K vs oil → $100 divergence — $5B options cluster bullish`,
    
    // Tweet 6
    `🎯 ONE-LINER:
DC is where crypto lives or dies this week — Clarity Act has weeks to pass, SEC racing to publish safe harbor, and Franklin Templeton told Wall Street agentic AI on blockchain rails is the real trade.

#Base #Agentic #Crypto #TrenchAlpha`
  ];

  try {
    console.log('Posting thread...');
    let prev_id = null;
    
    for (let i = 0; i < tweets.length; i++) {
      const result = await rwClient.v2.tweet(tweets[i]);
      console.log(`Tweet ${i+1} posted: ${result.data.id}`);
      
      // Small delay between tweets
      await new Promise(r => setTimeout(r, 5000));
    }
    
    console.log('Thread posted successfully!');
  } catch (error: any) {
    console.error('Thread failed:', error.message);
  }
}

postThread();