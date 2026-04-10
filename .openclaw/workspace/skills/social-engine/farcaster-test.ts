import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });
import { postCast } from './scripts/farcaster-client.js';

async function run() {
  try {
    const res = await postCast("Test ping from OpenClaw via Neynar.");
    console.log(res);
  } catch(e: any) {
    console.error(e.message || e);
  }
}
run();
