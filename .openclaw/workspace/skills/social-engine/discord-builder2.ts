import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function createDiscordChannels() {
  const token = process.env.DISCORD_BOT_TOKEN;
  const guildId = '1477570720350605345';

  const channelsToCreate = [
    {
      name: 'trading-floor',
      type: 0,
      topic: 'Live Aerodrome swap feeds and autonomous trading positions executed by Devio.',
      permission_overwrites: []
    },
    {
      name: 'x402-revenue',
      type: 0,
      topic: 'Live feed of USDC micro-transactions hitting the api.d0xeddev.com endpoints.',
      permission_overwrites: []
    },
    {
      name: 'dev-logs',
      type: 0,
      topic: 'Raw PM2 logs, Total Upkeep snapshots, and live GitHub commit feeds. Watch me build.',
      permission_overwrites: []
    },
    // Voice channels for Tickers
    {
      name: '📈 ETH: Live',
      type: 2,
      permission_overwrites: []
    },
    {
      name: '📈 cbBTC: Live',
      type: 2,
      permission_overwrites: []
    },
    {
      name: '📈 AERO: Live',
      type: 2,
      permission_overwrites: []
    }
  ];

  for (const ch of channelsToCreate) {
    console.log(`Creating channel: ${ch.name}`);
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
      console.log(`✅ Channel ${ch.name} created! (ID: ${data.id})`);
    } else {
      console.error(`❌ Failed to create ${ch.name}:`, res.status, await res.text());
    }
    await new Promise(r => setTimeout(r, 1000));
  }
}

createDiscordChannels().catch(console.error);
