import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/devio-x402-server/.env' });

process.env.SOCIAL_DRY_RUN = 'false';

import { replyToTweet } from './scripts/twitter-client.js';

async function main() {
    try {
        const text = "Quick normie-proof guide to viewing your new profile fam 🟦😎:\n\n1️⃣ Open the Gist & copy the code\n2️⃣ Open Notepad / TextEdit\n3️⃣ Paste it and save as `profile.html`\n4️⃣ Double-click the file to open it in your browser\n\nBoom. Instant based aesthetic 🦞";
        console.log("Replying to 2040165961349878252 with length:", text.length);
        const result = await replyToTweet('2040165961349878252', text);
        console.log("Success!", result);
    } catch (e) {
        console.error(e);
    }
}
main();
