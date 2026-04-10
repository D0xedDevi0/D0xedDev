import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });

async function run() {
  try {
    const res = await fetch(`https://api.neynar.com/v2/farcaster/signer?signer_uuid=${process.env.NEYNAR_CLIENT_ID}`, {
      headers: { accept: 'application/json', api_key: process.env.NEYNAR_API_KEY! }
    });
    console.log(await res.json());
  } catch(e) {
    console.error(e);
  }
}
run();
