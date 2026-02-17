#!/usr/bin/env tsx
import { generateJwt } from "@coinbase/cdp-sdk/auth";
import { readFileSync } from 'fs';

async function main() {
    console.error('🔐 Generating CDP JWT (inline test)...');
    
    // Load key exactly as working version
    const keyData = JSON.parse(readFileSync('CDP_API_KEY.json', 'utf-8'));
    
    console.error('📝 Key name:', keyData.name.substring(0, 50) + '...');
    console.error('📝 Key length:', keyData.privateKey.length);
    
    // Generate exactly as working version
    const token = await generateJwt({
        apiKeyId: keyData.name,
        apiKeySecret: keyData.privateKey,
        requestMethod: "POST",
        requestHost: "api.cdp.coinbase.com",
        requestPath: "/platform/v2/x402",
        expiresIn: 120
    });
    
    console.error('✅ JWT Generated Successfully!');
    console.log(token);
}

main().catch((error) => {
    console.error('❌ Error:', error.message);
    process.exit(1);
});
