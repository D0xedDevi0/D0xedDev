import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function getTg() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates`);
  console.log(await res.json());
}
getTg().catch(console.error);
