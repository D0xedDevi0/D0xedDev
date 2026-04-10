import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env", override: true });

async function run() {
  try {
    const res = await fetch(`https://api.neynar.com/v2/farcaster/cast?identifier=0x969290532f2864a4620206348435819ecb478956&type=hash`, {
      headers: { accept: 'application/json', api_key: process.env.NEYNAR_API_KEY! }
    });
    console.log(await res.json());
  } catch(e) {
    console.error(e);
  }
}
run();
