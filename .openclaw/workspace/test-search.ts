import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env", override: true });

async function run() {
  const res = await fetch(`https://api.neynar.com/v2/farcaster/cast/search?q=@d0xeddev&limit=10`, {
    headers: { accept: 'application/json', api_key: process.env.NEYNAR_API_KEY! }
  });
  console.log(await res.json());
}
run();
