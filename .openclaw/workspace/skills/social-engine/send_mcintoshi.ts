import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function run() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  
  // Chat ID for "🟦D0xed Dev's Den🟦" (from previous context, we know we are in this group)
  // Let's look up the recent updates to get the exact chat ID if we don't have it, or just use the current chat ID.
  // Actually, we can use the OpenClaw message tool to send the command to the current Telegram group!
  console.log("Ready to send /help@MCINTOSHIbot natively.");
}
run();
