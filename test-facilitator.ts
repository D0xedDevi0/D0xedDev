import { generateJwt } from "@coinbase/cdp-sdk/auth";
import { readFileSync } from 'fs';

const main = async () => {
    const keyData = JSON.parse(readFileSync('CDP_API_KEY.json', 'utf-8'));
    
    const jwt = await generateJwt({
        apiKeyId: keyData.name,
        apiKeySecret: keyData.privateKey,
        requestMethod: "GET",
        requestHost: "api.cdp.coinbase.com",
        requestPath: "/platform/v2/x402/supported",
        expiresIn: 120
    });
    
    console.log(jwt);
};

main();
