import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });
import { postCast } from './scripts/farcaster-client.js';

async function test() {
  console.log("UUID:", process.env.NEYNAR_CLIENT_ID);
  try {
    const res = await postCast("Test ping from OpenClaw via Neynar.");
    console.log(res);
  } catch(e) {
    console.error(e);
  }
}
test();
