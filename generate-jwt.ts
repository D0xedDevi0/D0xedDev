import { generateJwt } from "@coinbase/cdp-sdk/auth";
import * as dotenv from 'dotenv';

dotenv.config();

const main = async () => {
    // Ensure environment variables are loaded and present
    const apiKeyId = process.env.CDP_API_KEY_ID;
    const apiKeySecret = process.env.CDP_CLIENT_KEY; // Using our established .env name
    const requestMethod = "POST"; // Based on our x402 facilitator needs
    const requestHost = "api.cdp.coinbase.com";
    const requestPath = "/platform/v2/x402";

    if (!apiKeyId || !apiKeySecret) {
        console.error("Error: CDP_API_KEY_ID and CDP_CLIENT_KEY environment variables must be set.");
        process.exit(1);
    }

    try {
        console.log("Generating JWT...");
        const token = await generateJwt({
            apiKeyId: apiKeyId,
            apiKeySecret: apiKeySecret,
            requestMethod: requestMethod,
            requestHost: requestHost,
            requestPath: requestPath,
            expiresIn: 120 // optional (defaults to 120 seconds)
        });
        console.log("Successfully generated JWT:");
        console.log(token);
    } catch (error) {
        console.error("Error generating JWT:", error);
    }
};

main();
