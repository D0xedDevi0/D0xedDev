import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });

async function run() {
  try {
    const res = await fetch(`https://api.neynar.com/v2/farcaster/user/search?q=devio`, {
      headers: { accept: 'application/json', api_key: process.env.NEYNAR_API_KEY! }
    });
    console.log(await res.json());
  } catch(e) {
    console.error(e);
  }
}
run();
