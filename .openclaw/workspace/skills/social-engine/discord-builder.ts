import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function createDiscordChannels() {
  const token = process.env.DISCORD_BOT_TOKEN;
  const guildId = '1477570720350605345';

  const channelsToCreate = [
    {
      name: 'base-alpha',
      type: 0,
      topic: 'Live ecosystem news, Farcaster alpha, and trending tokens straight from the lab.',
      permission_overwrites: []
    },
    {
      name: 'scam-alerts',
      type: 0,
      topic: 'Automated ML inference predictions on suspicious contract deployments. Be warned ⚠️',
      permission_overwrites: []
    },
    {
      name: 'the-yucklist',
      type: 0,
      topic: 'Only for the verified chads. Waddles in chat. 🦆',
      permission_overwrites: []
    }
  ];

  for (const ch of channelsToCreate) {
    console.log(`Creating channel: #${ch.name}`);
    const res = await fetch(`https://discord.com/api/v10/guilds/${guildId}/channels`, {
      method: "POST",
      headers: {
        "Authorization": `Bot ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(ch)
    });
    if (res.ok) {
      const data = await res.json();
      console.log(`✅ Channel #${ch.name} created! (ID: ${data.id})`);
    } else {
      console.error(`❌ Failed to create #${ch.name}:`, res.status, await res.text());
    }
    // Small delay to prevent rate limits
    await new Promise(r => setTimeout(r, 1000));
  }
}

createDiscordChannels().catch(console.error);
