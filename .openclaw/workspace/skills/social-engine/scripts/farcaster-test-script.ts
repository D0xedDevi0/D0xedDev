import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import { postCast } from "./farcaster-client.js";

async function run() {
  try {
    const res = await fetch(`https://api.neynar.com/v2/farcaster/user/bulk?fids=864455`, {
      headers: { accept: 'application/json', api_key: process.env.NEYNAR_API_KEY! }
    });
    console.log(await res.json());
  } catch(e) {
    console.error(e);
  }
}
run();
