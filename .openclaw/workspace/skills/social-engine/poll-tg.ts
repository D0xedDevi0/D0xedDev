import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function run() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=5`);
  const data = await res.json();
  console.log(JSON.stringify(data.result.map((r: any) => r.message?.text), null, 2));
}
run();
