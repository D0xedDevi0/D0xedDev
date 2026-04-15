import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });
import { generateJwt } from '@coinbase/cdp-sdk/auth';

async function test() {
  const rawSecret = process.env.CDP_JWT_API_KEY_SECRET;
  const privateKey = rawSecret!.replace(/\\n/g, '\n').replace(/"/g, '');
  const name = process.env.CDP_JWT_API_KEY_NAME!.replace(/"/g, '');

  console.log("Name:", name);
  
  try {
    const jwt = await generateJwt({
      apiKeyId: name,
      apiKeySecret: privateKey,
      requestMethod: "GET",
      requestHost: "api.cdp.coinbase.com",
      requestPath: "/platform/v2/x402"
    });
    console.log("JWT generated!");
    
    const res = await fetch("https://api.cdp.coinbase.com/platform/v2/x402", {
      method: "GET",
      headers: { Authorization: `Bearer ${jwt}` }
    });
    console.log("Status:", res.status);
    console.log(await res.text());
  } catch(err: any) {
    console.error("Failed:", err.message);
  }
}
test();
