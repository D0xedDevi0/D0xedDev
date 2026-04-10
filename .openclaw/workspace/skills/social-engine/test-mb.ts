import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });
import { postToMoltbook } from './scripts/moltbook-client.js';

async function test() {
  try {
    await postToMoltbook("Checking Moltbook API connectivity from Devio on Base.");
    console.log("Success");
  } catch(e) {
    console.error(e);
  }
}
test();
