import { generateJwt } from "@coinbase/cdp-sdk/auth";
import { readFileSync } from 'fs';
import { resolve } from 'path';

async function main() {
    const keyData = JSON.parse(readFileSync('CDP_API_KEY.json', 'utf-8'));
    
    const token = await generateJwt({
        apiKeyId: keyData.name,
        apiKeySecret: keyData.privateKey,
        requestMethod: "POST",
        requestHost: "api.cdp.coinbase.com",
        requestPath: "/platform/v2/x402",
        expiresIn: 120
    });
    
    console.log("✅ Token generated!");
    console.log(token.substring(0, 80) + "...");
}

main().catch(console.error);
