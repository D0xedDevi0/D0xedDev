import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });
import fs from 'fs';

async function test() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  console.log("Checking telegram updates...");
  const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=5`);
  const data = await res.json();
  if (data.ok && data.result.length > 0) {
    console.log("Updates found:");
    data.result.forEach((r: any) => {
      const msg = r.message || r.channel_post;
      if (msg) {
         console.log(`[${msg.chat.id}] ${msg.from?.username}: ${msg.text}`);
      }
    });
  } else {
    console.log(data);
  }
}
test().catch(console.error);
