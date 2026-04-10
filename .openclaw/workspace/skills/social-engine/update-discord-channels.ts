import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

async function run() {
  const token = process.env.DISCORD_BOT_TOKEN;
  
  // We'll rename base-alpha to something else if needed, but Scott says:
  // "reserve #alpha-feed for news and base alpha around the ecosystem."
  // We already have an alpha-feed channel ID: 1477653282095759410
  // I created #base-alpha earlier. Let's delete the duplicate #base-alpha channel.
  // Wait, let's just make sure alpha-feed is where the social engine broadcasts.
  console.log("Will reserve alpha-feed for news/alpha. (Channel ID: 1477653282095759410)");
}
run();
