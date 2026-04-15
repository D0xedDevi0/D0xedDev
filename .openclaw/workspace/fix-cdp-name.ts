import { generateJwt } from '@coinbase/cdp-sdk/auth';

async function test() {
  const name = "organizations/a8965f8b-d964-41fc-81d9-22ed8b19de11/apiKeys/7b4a135b-b7af-4ce0-bd1c-6a0f3366399c";
  const privateKey = "-----BEGIN EC PRIVATE KEY-----\nMHcCAQEEIIeBeSeUxhvFG6FOmeG7OJ2h6orhufrf6T6kujG7ueFYoAoGCCqGSM49\nAwEHoUQDQgAEW9oaJf8Kwd58KSib6/xdXZgir0dl5tMEoVS7OuhIpIORHuYo/x20\n+LPDIh5+vtD0ySNVcbfC5JhEz0iNykprRQ==\n-----END EC PRIVATE KEY-----";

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
