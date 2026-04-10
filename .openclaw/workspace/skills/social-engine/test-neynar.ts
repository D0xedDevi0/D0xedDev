import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function testN() {
  const res = await fetch("https://api.neynar.com/v2/farcaster/signer?signer_uuid=08201c27-43a5-4e84-9821-68490251292a", {
    headers: { "api_key": process.env.NEYNAR_API_KEY!, "accept": "application/json" }
  });
  console.log("Neynar status:", res.status);
  console.log(await res.text());
}
testN();
