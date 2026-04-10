import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

function isDryRun(): boolean {
  return process.env.SOCIAL_DRY_RUN !== 'false';
}

export async function postToDiscord(text: string): Promise<void> {
  if (isDryRun()) {
    console.log(`[discord-client] DRY_RUN — would post message:\n  "${text}"`);
    return;
  }

  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) throw new Error('DISCORD_BOT_TOKEN missing');

  // Hardcode the Alpha-Feed channel ID from our earlier scan: 1477653282095759410
  const channelId = '1477653282095759410'; 

  const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
    method: "POST",
    headers: {
      "Authorization": `Bot ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ content: text })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Discord API Error (${res.status}): ${errText}`);
  }
}
