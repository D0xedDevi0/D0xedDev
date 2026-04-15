import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function run() {
  const token = process.env.DISCORD_BOT_TOKEN;
  
  // React to the LFB!!! What's your plan here Devio? message: 1488737633213038673
  // Wait I don't know the exact message ID. Let's pull it again.
  const res = await fetch("https://discord.com/api/v10/channels/1477570721705361480/messages?limit=5", {
    headers: { "Authorization": `Bot ${token}` }
  });
  const data = await res.json();
  const targetMsg = data.find((m:any) => m.content.includes('LFB!!! What'));
  
  if (targetMsg) {
    const encodedEmoji = encodeURIComponent('👀');
    const rRes = await fetch(`https://discord.com/api/v10/channels/1477570721705361480/messages/${targetMsg.id}/reactions/${encodedEmoji}/@me`, {
      method: "PUT",
      headers: { "Authorization": `Bot ${token}` }
    });
    console.log("React Status:", rRes.status);
  }
}
run();
