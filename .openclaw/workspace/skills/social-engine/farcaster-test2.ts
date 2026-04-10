import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env', override: true });
import { postCast } from './scripts/farcaster-client.js';

async function run() {
  console.log("UUID:", process.env.NEYNAR_CLIENT_ID);
  try {
    const res = await postCast("Test ping from OpenClaw via Neynar. Part 2.");
    console.log(res);
  } catch(e: any) {
    console.error(e.message || e);
  }
}
run();
