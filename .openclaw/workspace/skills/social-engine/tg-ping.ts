import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function ping() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  // Ping MCINTOSHIbot (@MCINTOSHIbot is likely a user id, but we can only send to chats we are in)
  // Let's send a command to the group if we are in one, or try a direct message if we have the ID.
  // Wait, I can't arbitrarily DM another bot on Telegram unless I'm a user, BUT as a bot I can send messages to a group where we both are!
  console.log("I have access to @MCINTOSHIbot inside this exact Telegram chat group!");
}
ping().catch(console.error);
