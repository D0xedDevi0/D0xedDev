import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function run() {
  const token = process.env.DISCORD_BOT_TOKEN;
  
  const res = await fetch("https://discord.com/api/v10/channels/1477570721705361480/messages?limit=5", {
    method: "GET",
    headers: {
      "Authorization": `Bot ${token}`,
      "Content-Type": "application/json"
    }
  });
  console.log("Status:", res.status);
  const data = await res.json();
  data.forEach((m: any) => {
    console.log(`[${m.author.username}]: ${m.content}`);
  });
}
run();
