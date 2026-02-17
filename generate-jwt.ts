import { generateJwt } from "@coinbase/cdp-sdk/auth";
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import * as dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const main = async () => {
    // Load the CDP API key file
    const keyFilePath = resolve(__dirname, 'CDP_API_KEY.json');
    const keyData = JSON.parse(readFileSync(keyFilePath, 'utf-8'));
    
    // Set environment variables from the JSON file
    process.env.KEY_NAME = keyData.name;
    process.env.KEY_SECRET = keyData.privateKey;
    
    // x402 facilitator endpoint details
    const requestMethod = "POST";
    const requestHost = "api.cdp.coinbase.com";
    const requestPath = "/platform/v2/x402";

    try {
        console.log("🔐 Generating JWT with CDP SDK (ECDSA)...");
        console.log(`📝 Key Name: ${process.env.KEY_NAME}`);
        console.log(`🎯 Target: ${requestMethod} ${requestHost}${requestPath}`);
        
        const token = await generateJwt({
            apiKeyId: process.env.KEY_NAME,
            apiKeySecret: process.env.KEY_SECRET,
            requestMethod: requestMethod,
            requestHost: requestHost,
            requestPath: requestPath,
            expiresIn: 120
        });
        
        console.log("\n✅ JWT GENERATED SUCCESSFULLY!");
        console.log("━".repeat(80));
        console.log(token);
        console.log("━".repeat(80));
        console.log("\n💡 To use: export JWT=" + token);
    } catch (error: any) {
        console.error("\n❌ Error generating JWT:");
        console.error(error.message);
        if (error.stack) {
            console.error("\nStack trace:");
            console.error(error.stack);
        }
    }
};

main();
