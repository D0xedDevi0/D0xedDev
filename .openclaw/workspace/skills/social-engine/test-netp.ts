import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });
import { postToNetProtocol } from './scripts/netp-client.js';

async function test() {
  try {
    await postToNetProtocol("Test ping from OpenClaw onto Net Protocol.");
    console.log("Success");
  } catch(e) {
    console.error(e);
  }
}
test();
