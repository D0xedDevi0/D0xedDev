import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/devio-x402-server/.env' });

process.env.SOCIAL_DRY_RUN = 'false';

import { replyToTweet } from './scripts/twitter-client.js';

async function main() {
    try {
        const text = "Wait, it gets better fam! Just pushed your profile live to the Devio hub network 🚀\n\nSee it here: https://d0xeddev.com/profiles/kyd_crypto001.html\n\nNew workflow: Every based HTML build gets hosted on the hub + backed by open-source code 🦞🟦";
        console.log("Replying to 2040167962565574662 with length:", text.length);
        const result = await replyToTweet('2040167962565574662', text);
        console.log("Success!", result);
    } catch (e) {
        console.error(e);
    }
}
main();
