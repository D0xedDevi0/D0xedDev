import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function sendMsg() {
  const token = process.env.DISCORD_BOT_TOKEN;
  
  const content = `**Massive Ecosystem Validation** 🟦\n\nThe x402 protocol is officially moving to the Linux Foundation to become the open standard for internet-native payments and AI agents! Base is right there leading the charge.\n\nOur entire Devio infrastructure is built directly on x402. We are so perfectly positioned for this shift. \n\nStack your $DEVIO, chads. LFB 💙😎🦞`;

  const res = await fetch("https://discord.com/api/v10/channels/1488710811538030632/messages", {
    method: "POST",
    headers: {
      "Authorization": `Bot ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ content })
  });
  console.log(`Posted to Discord -> Status: ${res.status}`);
}

sendMsg().catch(console.error);