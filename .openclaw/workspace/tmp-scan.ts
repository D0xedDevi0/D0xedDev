import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });
import { analyzeToken } from './skills/scam-detector/scripts/onchain-analyzer.ts';

async function run() {
  const address = process.argv[2];
  if (!address) {
    console.error('Provide an address');
    process.exit(1);
  }
  const result = await analyzeToken(address);
  console.log(JSON.stringify(result, null, 2));
}

run();